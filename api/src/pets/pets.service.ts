import { randomInt } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  actionCoinCost,
  applyAction,
  assertCanOpenSecondPlace,
  assertDistinctName,
  assertHelperFree,
  companionPlaces,
  freePlace,
  hasRaisedAnAdult,
  consultationBill,
  createPet,
  heirloomOf,
  installUpgrades,
  isUnique,
  simulate,
  traitsOf,
  WISH,
  BIRTHDAY,
  rollPresent,
  type GameRules,
  type Heirloom,
  type ItemId,
  type MissionSignal,
  type PetAction,
  type PetEvent,
  type PetState,
} from '@2tamago/core';
import type {
  ActionResponse,
  AdoptBody,
  AlbumEntry,
  MeResponse,
  Notice,
  OwnerActionBody,
} from '@2tamago/core/contracts';
import { and, asc, desc, eq, ne, type SQL } from 'drizzle-orm';
import { AnnouncementService } from '../announcements/announcement.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { Clock, weekOf } from '../common/clock.js';
import { AppConfig } from '../config/app-config.js';
import { saveTricksScore } from '../contests/tricks-entry.js';
import { GameRulesService } from '../game/game-rules.service.js';
import type { Database, Transaction } from '../database/database.js';
import {
  interactions,
  petCuddles,
  petFlowers,
  pets,
  players,
  type PetRow,
} from '../database/schema.js';
import { MissionsService } from '../missions/missions.service.js';
import { NameFilterService } from '../moderation/name-filter.service.js';
import { PlayersService } from '../players/players.service.js';
import { PotService } from '../pot/pot.service.js';
import { ownLivingPet, ownPet } from './own-pet.js';
import { notableEvents, toPetDto } from './pet-mapper.js';

export interface PetChange<T = undefined> {
  state: PetState;
  events: PetEvent[];
  extra?: T;
}

export interface MutationResult<T> {
  row: PetRow;
  ownerName: string;
  events: PetEvent[];
  extra: T | undefined;
}

/**
 * Persistence of pets around the pure engine. Every change goes through
 * `mutate()`: lock the row, run the engine, save, log notable events, all in
 * one transaction. Row locks (rather than a global lock) keep players from
 * stepping on each other while letting different pets change in parallel.
 */
@Injectable()
export class PetsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly gameRules: GameRulesService,
    private readonly clock: Clock,
    private readonly players: PlayersService,
    private readonly activity: ActivityService,
    private readonly announcements: AnnouncementService,
    private readonly nameFilter: NameFilterService,
    private readonly missions: MissionsService,
    private readonly config: AppConfig,
    private readonly pot: PotService,
  ) {}

  private get rules(): GameRules {
    return this.gameRules.current;
  }

  now(): number {
    return this.clock.now();
  }

  async me(playerId: string, isAdmin: boolean): Promise<MeResponse> {
    await this.players.claimDailyBonus(playerId, this.rules);
    const pets = (await this.latestByPlace(playerId)).map((pet) =>
      toPetDto(pet.row, pet.ownerName),
    );
    const player = await this.players.get(this.db, playerId);
    const inventory = await this.players.inventory(this.db, playerId);
    return {
      player: this.players.toDto(player, isAdmin),
      pet: pets[0] ?? null,
      pets,
      places: companionPlaces(inventory, this.rules),
      secondPlaceUnlocked: hasRaisedAnAdult(await this.everyState(playerId)),
      inventory,
      room: await this.players.room(this.db, playerId),
      heirloom: player.heirloom,
      heirlooms: await this.heirlooms(this.db, playerId),
      serverTime: this.now(),
    };
  }

  /** The latest pet of each of the player's places, brought up to date, first place first. */
  private async latestByPlace(playerId: string) {
    const rows = await this.db
      .selectDistinctOn([pets.slot], { id: pets.id })
      .from(pets)
      .where(ownPet(playerId))
      .orderBy(asc(pets.slot), desc(pets.createdAt));
    const found = [];
    for (const { id } of rows) found.push((await this.sync(eq(pets.id, id)))!);
    return found;
  }

  /** The living companions of the player, brought up to date, first place first. */
  async living(playerId: string) {
    return (await this.latestByPlace(playerId)).filter((pet) => pet.row.status === 'alive');
  }

  /** Every pet the player ever had, as it is now. */
  private async everyState(playerId: string): Promise<PetState[]> {
    const rows = await this.db.select({ state: pets.state }).from(pets).where(ownPet(playerId));
    return rows.map(({ state }) => simulate(state, this.now(), this.rules).state);
  }

  /** Refuses the second place to who never raised an adult. */
  async assertCanOpenSecondPlace(playerId: string): Promise<void> {
    assertCanOpenSecondPlace(await this.everyState(playerId));
  }

  async adopt(playerId: string, body: AdoptBody) {
    await this.nameFilter.assertAllowed(body.name);
    // A companion that left since the last visit frees its place.
    await this.living(playerId);
    const now = this.now();
    return this.db.transaction(async (tx) => {
      // One adoption at a time: two requests cannot both take a place or one heirloom.
      await this.players.lock(tx, playerId);
      const player = await this.players.get(tx, playerId);
      const inventory = await this.players.inventory(tx, playerId);
      const living = await tx
        .select({ slot: pets.slot, state: pets.state })
        .from(pets)
        .where(ownLivingPet(playerId));
      const slot = freePlace(
        living.map((pet) => pet.slot),
        companionPlaces(inventory, this.rules),
      );
      if (slot === null) throw alreadyHasPet();
      assertDistinctName(
        living.map((pet) => pet.state),
        body.name,
      );
      // What a retired companion handed down goes to this egg: the one the player chose, or the
      // latest retirement's, once each.
      const options = await this.heirlooms(tx, playerId);
      const heirloom = this.chooseHeirloom(options, body.heirloomFrom, player.heirloom);
      const state = createPet({ ...body, seed: randomInt(2 ** 32), heirloom, now }, this.rules);
      installUpgrades(state, inventory);
      const inserted = await tx
        .insert(pets)
        .values({ ownerId: playerId, slot, status: state.status, state })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) throw alreadyHasPet();
      if (player.heirloom) await this.players.setHeirloom(tx, playerId, null);
      if (heirloom?.petId) {
        await tx.insert(interactions).values({
          actorId: playerId,
          petId: heirloom.petId,
          kind: 'heirloom',
          day: this.players.today(),
        });
      }
      return toPetDto(inserted[0]!, player.displayName);
    });
  }

  /** The retired companions the player's next egg can descend from, latest retirement first. */
  private async heirlooms(
    executor: Database | Transaction,
    playerId: string,
  ): Promise<(Heirloom & { petId: string })[]> {
    const rows = await executor
      .select({ id: pets.id, state: pets.state })
      .from(pets)
      .where(and(eq(pets.ownerId, playerId), eq(pets.status, 'retired')));
    const used = new Set(
      (
        await executor
          .select({ petId: interactions.petId })
          .from(interactions)
          .where(and(eq(interactions.actorId, playerId), eq(interactions.kind, 'heirloom')))
      ).map((row) => row.petId),
    );
    return rows
      .filter((row) => !used.has(row.id))
      .sort((a, b) => (b.state.endedAt ?? 0) - (a.state.endedAt ?? 0))
      .flatMap((row) => {
        const heirloom = heirloomOf(row.state);
        return heirloom ? [{ ...heirloom, petId: row.id }] : [];
      });
  }

  /** `choice`: a retired companion's id, `null` for none, `undefined` for the saved one. */
  private chooseHeirloom(
    options: (Heirloom & { petId: string })[],
    choice: string | null | undefined,
    saved: Heirloom | null,
  ): Heirloom | null {
    if (choice === null) return null;
    if (choice === undefined) {
      // An heirloom whose companion was already used for an egg is not given twice.
      return saved && (!saved.petId || options.some((o) => o.petId === saved.petId)) ? saved : null;
    }
    const chosen = options.find((option) => option.petId === choice);
    if (!chosen) throw new ConflictException({ statusCode: 409, code: 'invalid_heirloom' });
    return chosen;
  }

  async act(playerId: string, action: OwnerActionBody, petId?: string): Promise<ActionResponse> {
    const notices: Notice[] = [];
    const result = await this.mutate(ownPet(playerId, petId), async (state, now, tx, row) => {
      // A stay is hosted, and help given, by one of the owner's own retired companions.
      let engineAction: PetAction = action;
      if (action.type === 'startStay' || action.type === 'inviteHelper') {
        const [host] = await tx
          .select({ id: pets.id, state: pets.state })
          .from(pets)
          .where(
            and(eq(pets.id, action.host), eq(pets.ownerId, playerId), eq(pets.status, 'retired')),
          );
        if (!host) throw new ConflictException({ statusCode: 409, code: 'invalid_host' });
        if (action.type === 'inviteHelper') {
          assertHelperFree(await this.otherCompanions(tx, playerId, row.id), host.id);
        }
        // A host that retired neglected passes on less (the client does not say it).
        const hostNeglected = !!host.state.retiredNeglected;
        engineAction =
          action.type === 'startStay'
            ? { ...action, hostNeglected }
            : { ...action, hostName: host.state.name, hostNeglected };
      }
      const change = applyAction(state, engineAction, now, this.rules);
      // Simple rations are not free: the owner pays (and the engine refused first if the pet
      // was not hungry, so a refused action costs nothing).
      const price = actionCoinCost(state, action, this.rules);
      if (price > 0) await this.players.spendCoins(tx, playerId, price);
      if (action.type === 'consultation') {
        notices.push(await this.payConsultation(tx, playerId, state.name));
      }
      // A retirement leaves an egg for the next companion.
      if (action.type === 'retire') {
        const heirloom = heirloomOf(change.state);
        if (heirloom) await this.players.setHeirloom(tx, playerId, { ...heirloom, petId: row.id });
      }
      // Treats, meals and medicines come out of the bag; the free care (no item) costs nothing.
      const spent =
        action.type === 'treat' || action.type === 'feed' || action.type === 'medicine'
          ? action.item
          : undefined;
      if (spent !== undefined) {
        if (!(await this.players.takeItem(tx, playerId, spent))) throw missingItem();
      }
      if ((action.type === 'equip' || action.type === 'dress') && action.item !== null) {
        if (!(await this.players.hasItem(tx, playerId, action.item))) throw missingItem();
      }
      const reward = action.type === 'play' ? 2 : action.type === 'train' ? 1 : 0;
      if (reward > 0) {
        const earned = await this.players.earnCappedReward(tx, playerId, reward);
        if (earned > 0) notices.push({ code: 'coins_earned', count: earned });
      }
      notices.push(...(await this.rewardWishes(tx, playerId, change.events)));
      if (action.type === 'celebrate') {
        await this.players.addItem(tx, playerId, BIRTHDAY.item);
        await this.players.addCoins(tx, playerId, BIRTHDAY.coins);
        notices.push({
          code: 'birthday_party',
          petName: state.name,
          item: BIRTHDAY.item,
          coins: BIRTHDAY.coins,
        });
      }
      if (action.type === 'takePresent') {
        const present = rollPresent(Math.random);
        if (present.coins > 0) await this.players.addCoins(tx, playerId, present.coins);
        if (present.item) await this.players.addItem(tx, playerId, present.item);
        notices.push({ code: 'present_found', petName: state.name, ...present });
      }
      const signal = missionSignal(action, state, change.state);
      if (signal) notices.push(...(await this.missions.record(tx, playerId, signal)));
      return change;
    });
    return {
      pet: toPetDto(result.row, result.ownerName),
      events: result.events,
      coins: await this.players.coinsOf(playerId),
      notices,
    };
  }

  /**
   * The player's other living companions, for the rules that concern several of them. Locks the
   * player, so that two requests on two pets cannot both pass the same check.
   */
  async otherCompanions(tx: Transaction, playerId: string, petId: string): Promise<PetState[]> {
    await this.players.lock(tx, playerId);
    const rows = await tx
      .select({ state: pets.state })
      .from(pets)
      .where(and(ownLivingPet(playerId), ne(pets.id, petId)));
    return rows.map((row) => row.state);
  }

  /** The "sécu": the common pot refunds what it can, the player pays the rest. */
  private async payConsultation(
    tx: Transaction,
    playerId: string,
    petName: string,
  ): Promise<Notice> {
    // The player's row before the pot's, in the order the wealth tax locks them: no deadlock.
    await this.players.lock(tx, playerId);
    const { refund, due } = consultationBill(await this.pot.lockBalance(tx), this.rules);
    if (due > 0) await this.players.spendCoins(tx, playerId, due);
    if (refund > 0) await this.pot.take(tx, refund);
    return { code: 'consultation', petName, refund, paid: due };
  }

  /** Coins for the wishes the owner just granted (outside the daily cap: wishes are few a day). */
  async rewardWishes(tx: Transaction, playerId: string, events: PetEvent[]): Promise<Notice[]> {
    const granted = events.filter((event) => event.type === 'wish_granted').length;
    if (granted === 0) return [];
    await this.players.addCoins(tx, playerId, granted * WISH.coins);
    return [
      { code: 'coins_earned', count: granted * WISH.coins },
      ...(await this.missions.record(tx, playerId, 'wish', granted)),
    ];
  }

  async album(playerId: string): Promise<AlbumEntry[]> {
    const rows = await this.db
      .select()
      .from(pets)
      .where(eq(pets.ownerId, playerId))
      .orderBy(desc(pets.createdAt));
    const today = this.players.today();
    const flowerRows = await this.db
      .select({ petId: petFlowers.petId, day: petFlowers.day })
      .from(petFlowers)
      .innerJoin(pets, eq(pets.id, petFlowers.petId))
      .where(eq(pets.ownerId, playerId));
    const flowers = new Map<string, { count: number; today: boolean }>();
    for (const { petId, day } of flowerRows) {
      const entry = flowers.get(petId) ?? { count: 0, today: false };
      entry.count += 1;
      entry.today ||= day === today;
      flowers.set(petId, entry);
    }
    const cuddleRows = await this.db
      .select({ petId: petCuddles.petId, day: petCuddles.day })
      .from(petCuddles)
      .innerJoin(pets, eq(pets.id, petCuddles.petId))
      .where(eq(pets.ownerId, playerId));
    const cuddles = new Map<string, { count: number; today: boolean }>();
    for (const { petId, day } of cuddleRows) {
      const entry = cuddles.get(petId) ?? { count: 0, today: false };
      entry.count += 1;
      entry.today ||= day === today;
      cuddles.set(petId, entry);
    }
    return rows.map(({ id, state }) => ({
      petId: id,
      name: state.name,
      species: state.species,
      stage: state.stage,
      form: state.form,
      color: state.color,
      traits: traitsOf(state),
      status: state.status as AlbumEntry['status'],
      bornAt: state.bornAt,
      endedAt: state.endedAt,
      flowers: flowers.get(id)?.count ?? 0,
      flowerToday: flowers.get(id)?.today ?? false,
      cuddles: cuddles.get(id)?.count ?? 0,
      cuddleToday: cuddles.get(id)?.today ?? false,
    }));
  }

  /** Lays a flower for one of the player's companions who is gone, once a day. */
  async layFlower(playerId: string, petId: string): Promise<void> {
    const [row] = await this.db
      .select({ status: pets.status })
      .from(pets)
      .where(and(eq(pets.id, petId), eq(pets.ownerId, playerId)));
    if (row?.status !== 'gone') {
      throw new NotFoundException({ statusCode: 404, code: 'no_pet' });
    }
    const inserted = await this.db
      .insert(petFlowers)
      .values({ petId, day: this.players.today() })
      .onConflictDoNothing()
      .returning();
    if (inserted.length === 0) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Tu as déjà déposé une fleur aujourd’hui.',
        code: 'already_flowered',
      });
    }
  }

  /** Cuddles one of the player's retired companions, once a day. */
  async cuddle(playerId: string, petId: string): Promise<void> {
    const [row] = await this.db
      .select({ status: pets.status })
      .from(pets)
      .where(and(eq(pets.id, petId), eq(pets.ownerId, playerId)));
    if (row?.status !== 'retired') {
      throw new NotFoundException({ statusCode: 404, code: 'no_pet' });
    }
    const inserted = await this.db
      .insert(petCuddles)
      .values({ petId, day: this.players.today() })
      .onConflictDoNothing()
      .returning();
    if (inserted.length === 0) {
      throw new ConflictException({ statusCode: 409, code: 'already_cuddled' });
    }
  }

  /** Puts a just-bought upgrade to work on the player's living companions. */
  async applyUpgrades(playerId: string): Promise<void> {
    const living = await this.db.select({ id: pets.id }).from(pets).where(ownLivingPet(playerId));
    for (const { id } of living) {
      await this.mutate(eq(pets.id, id), (state, now) => simulate(state, now, this.rules));
    }
  }

  /**
   * Brings the latest pet (of the lowest place) matching `where` up to date. Only writes when
   * something happened (an event), so plain reads stay cheap.
   */
  async sync(where: SQL): Promise<{ row: PetRow; ownerName: string } | null> {
    const latest = await this.findLatest(this.db, where);
    if (!latest) return null;
    const preview = simulate(latest.row.state, this.now(), this.rules);
    if (preview.events.length === 0) return latest;
    return this.mutate(eq(pets.id, latest.row.id), (state, now) =>
      simulate(state, now, this.rules),
    );
  }

  /** Locks the latest pet (of the lowest place) matching `where`, applies `change`, saves it. */
  async mutate<T = undefined>(
    where: SQL,
    change: (
      state: PetState,
      now: number,
      tx: Transaction,
      row: PetRow,
    ) => PetChange<T> | Promise<PetChange<T>>,
  ): Promise<MutationResult<T>> {
    const result = await this.db.transaction(async (tx) => {
      const found = await this.findLatest(tx, where, true);
      if (!found) {
        throw new NotFoundException({
          statusCode: 404,
          code: 'no_pet',
        });
      }
      const now = this.now();
      const { state, events, extra } = await change(found.row.state, now, tx, found.row);
      // After the engine brought it up to date: an upgrade never works backwards in time.
      installUpgrades(state, await this.players.inventory(tx, found.row.ownerId));
      const [row] = await tx
        .update(pets)
        .set({ state, status: state.status, updatedAt: new Date(now) })
        .where(eq(pets.id, found.row.id))
        .returning();
      await saveTricksScore(tx, weekOf(now, this.config.game.timezone).id, found.row.id, state);
      const kept = await this.handOverFinds(tx, found.row.ownerId, events);
      for (const event of notableEvents(kept)) {
        await this.activity.record(tx, found.row.ownerId, 'pet_event', {
          ...event.data,
          event: event.type,
          petName: state.name,
          at: event.at,
        });
      }
      return { row: row!, ownerName: found.ownerName, events: kept, extra };
    });
    // Once the change is saved for good, not before: a rolled back hatching is not news.
    this.announcements.petEvents(
      {
        petName: result.row.state.name,
        ownerName: result.ownerName,
        species: result.row.state.species,
        form: result.row.state.form,
      },
      result.events,
    );
    return result;
  }

  /**
   * Gives the owner what the pet brought back from the boarding house, whichever request ended
   * the stay. Returns the events without the finds that bring nothing: an accessory or a piece of
   * decoration is kept once.
   */
  private async handOverFinds(
    tx: Transaction,
    ownerId: string,
    events: PetEvent[],
  ): Promise<PetEvent[]> {
    const kept: PetEvent[] = [];
    for (const event of events) {
      if (event.type === 'boarding_find') {
        const item = event.data!.item as ItemId;
        if (isUnique(item) && (await this.players.hasItem(tx, ownerId, item))) continue;
        await this.players.addItem(tx, ownerId, item);
      }
      kept.push(event);
    }
    return kept;
  }

  private async findLatest(executor: Database | Transaction, where: SQL, lock = false) {
    const query = executor
      .select({ row: pets, ownerName: players.displayName })
      .from(pets)
      .innerJoin(players, eq(players.id, pets.ownerId))
      .where(where)
      .orderBy(asc(pets.slot), desc(pets.createdAt))
      .limit(1);
    const [found] = lock ? await query.for('update', { of: pets }) : await query;
    return found ?? null;
  }
}

/** What an owner action counts for in the daily missions (a caress on cooldown counts for nothing). */
function missionSignal(
  action: OwnerActionBody,
  before: PetState,
  after: PetState,
): MissionSignal | null {
  switch (action.type) {
    case 'play':
      return 'play';
    case 'train':
      return 'train';
    case 'treat':
      return 'treat';
    case 'feed':
      return action.item ? 'meal' : null;
    case 'caress':
      return after.lastCaressAt !== before.lastCaressAt ? 'caress' : null;
    default:
      return null;
  }
}

function alreadyHasPet() {
  return new ConflictException({ statusCode: 409, code: 'already_has_pet' });
}

function missingItem() {
  return new ConflictException({
    statusCode: 409,
    code: 'missing_item',
  });
}
