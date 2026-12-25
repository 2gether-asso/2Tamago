import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  applyAction,
  characterSheet,
  hashSeed,
  isSnack,
  moodOf,
  simulate,
  traitsOf,
  type GameRules,
  tellTale,
  type ItemId,
} from '@2tamago/core';
import { SEARCH_LIMITS } from '@2tamago/core/contracts';
import type {
  ActionResponse,
  Notice,
  PetDto,
  RetiredChatResponse,
  RetiredPet,
  SearchResults,
  VillagePet,
  VisitResponse,
} from '@2tamago/core/contracts';
import { and, desc, eq, ne, or } from 'drizzle-orm';
import { ActivityService } from '../activity/activity.service.js';
import { Clock } from '../common/clock.js';
import { EventsService } from '../events/events.service.js';
import { GameRulesService } from '../game/game-rules.service.js';
import { normalizeSearch } from '../common/search.js';
import type { Database, Executor } from '../database/database.js';
import { interactions, pets, players, type PetRow } from '../database/schema.js';
import { redactForVisitor, toPetDto } from '../pets/pet-mapper.js';
import { PetsService } from '../pets/pets.service.js';
import { MissionsService } from '../missions/missions.service.js';
import { PlayersService } from '../players/players.service.js';
import { affinityScore, compareVillage } from './affinity.js';
import { DaycareService } from './daycare.service.js';
import { FavoritesService } from './favorites.service.js';

export const CARESS_REWARD = 3;
const VILLAGE_SIZE = 60;
/** Other members' retired companions shown in the Résidence Senior (the viewer's own are never cut). */
const RETIRED_LIMIT = 200;
/** Pets considered before ranking, so that favorites and close players are never cut off. */
const VILLAGE_CANDIDATES = 500;

/**
 * The village: the other players' pets. Visitors can caress a pet once a day
 * and give it treats; the owner finds it in their activity feed.
 */
@Injectable()
export class VillageService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly gameRules: GameRulesService,
    private readonly clock: Clock,
    private readonly pets: PetsService,
    private readonly players: PlayersService,
    private readonly activity: ActivityService,
    private readonly favorites: FavoritesService,
    private readonly daycare: DaycareService,
    private readonly events: EventsService,
    private readonly missions: MissionsService,
  ) {}

  private get rules(): GameRules {
    return this.gameRules.current;
  }

  async list(viewerId: string): Promise<VillagePet[]> {
    const rows = await this.db
      .select({ pet: pets, ownerName: players.displayName })
      .from(pets)
      .innerJoin(players, eq(players.id, pets.ownerId))
      .where(and(eq(pets.status, 'alive'), ne(pets.ownerId, viewerId)))
      .orderBy(desc(pets.updatedAt))
      .limit(VILLAGE_CANDIDATES);
    const caressed = await this.caressedToday(this.db, viewerId);
    const favorite = await this.favorites.ids(viewerId);
    const contacts = await this.favorites.contacts(viewerId);
    const now = this.clock.now();
    const ranked = rows.map((row) => ({
      ...row,
      favorite: favorite.has(row.pet.ownerId),
      affinity: affinityScore(contacts.get(row.pet.ownerId) ?? { interactions: 0, encounters: 0 }),
      updatedAt: row.pet.updatedAt.getTime(),
    }));
    ranked.sort(compareVillage);
    return ranked.slice(0, VILLAGE_SIZE).map(({ pet, ownerName, favorite }) => {
      // Read-only preview: the owner's own visits persist the simulation.
      const state = simulate(pet.state, now, this.rules).state;
      return {
        petId: pet.id,
        name: state.name,
        species: state.species,
        stage: state.stage,
        form: state.form,
        color: state.color,
        traits: state.stage === 'egg' ? null : traitsOf(state),
        equipped: state.equipped,
        outfit: state.outfit ?? null,
        mood: moodOf(state),
        ownerId: pet.ownerId,
        ownerName,
        caressedToday: caressed.has(pet.id),
        favorite,
      };
    });
  }

  /**
   * The Résidence Senior: every retired companion of the village, the latest to retire first.
   * `query` keeps the companions whose name or owner matches (accents and case ignored).
   */
  async retired(viewerId: string, query = ''): Promise<RetiredPet[]> {
    const rows = await this.db
      .select({ pet: pets, ownerName: players.displayName })
      .from(pets)
      .innerJoin(players, eq(players.id, pets.ownerId))
      .where(eq(pets.status, 'retired'));
    const needle = normalizeSearch(query);
    const chatted = await this.chattedToday(this.db, viewerId);
    const matching = rows
      .map(({ pet, ownerName }) => {
        const { level, stats } = characterSheet(pet.state);
        return {
          petId: pet.id,
          name: pet.state.name,
          species: pet.state.species,
          stage: pet.state.stage,
          form: pet.state.form,
          color: pet.state.color,
          traits: traitsOf(pet.state),
          equipped: pet.state.equipped,
          outfit: pet.state.outfit ?? null,
          ownerId: pet.ownerId,
          ownerName,
          mine: pet.ownerId === viewerId,
          bornAt: pet.state.bornAt,
          endedAt: pet.state.endedAt,
          chattedToday: chatted.has(pet.id),
          sheet: { level, stats },
          tricks: pet.state.tricks,
        };
      })
      .filter(
        (pet) =>
          needle === '' ||
          normalizeSearch(pet.name).includes(needle) ||
          normalizeSearch(pet.ownerName).includes(needle),
      )
      .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
    const others = matching.filter((pet) => !pet.mine).slice(0, RETIRED_LIMIT);
    const mine = matching.filter((pet) => pet.mine);
    return [...mine, ...others].sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  }

  /**
   * Members and companions whose name matches (accents and case ignored). Eggs stay hidden, like
   * everywhere else in the village; companions that left are not listed.
   */
  async search(query: string): Promise<SearchResults> {
    const needle = normalizeSearch(query.trim());
    if (needle.length < SEARCH_LIMITS.minLength) return { players: [], pets: [] };
    const [playerRows, petRows] = await Promise.all([
      this.db
        .select({ id: players.id, displayName: players.displayName, avatarUrl: players.avatarUrl })
        .from(players),
      this.db
        .select({ pet: pets, ownerName: players.displayName })
        .from(pets)
        .innerJoin(players, eq(players.id, pets.ownerId))
        .where(or(eq(pets.status, 'alive'), eq(pets.status, 'retired'))),
    ]);
    const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
    return {
      players: playerRows
        .filter((row) => normalizeSearch(row.displayName).includes(needle))
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .slice(0, SEARCH_LIMITS.perKind),
      pets: petRows
        .filter(
          ({ pet }) =>
            pet.state.stage !== 'egg' && normalizeSearch(pet.state.name).includes(needle),
        )
        .map(({ pet, ownerName }) => ({
          petId: pet.id,
          name: pet.state.name,
          species: pet.state.species,
          stage: pet.state.stage,
          color: pet.state.color,
          status: pet.status === 'retired' ? ('retired' as const) : ('alive' as const),
          ownerId: pet.ownerId,
          ownerName,
        }))
        .sort(byName)
        .slice(0, SEARCH_LIMITS.perKind),
    };
  }

  async visit(viewerId: string, petId: string, isAdmin = false): Promise<VisitResponse> {
    const pet = await this.pets.sync(eq(pets.id, petId));
    if (!pet) throw notFound();
    const caressed = await this.caressedToday(this.db, viewerId);
    const daycareId = await this.daycare.activeFor(viewerId, petId);
    const dto = toPetDto(pet.row, pet.ownerName);
    // Hidden metrics stay hidden from visitors; only the owner, a caretaker and admins see them.
    const privileged = isAdmin || pet.row.ownerId === viewerId || daycareId !== null;
    return {
      pet: privileged ? dto : { ...dto, state: redactForVisitor(dto.state) },
      caressedToday: caressed.has(petId),
      daycareId,
      room: await this.players.room(this.db, pet.row.ownerId),
    };
  }

  async caress(viewerId: string, petId: string, isAdmin = false): Promise<ActionResponse> {
    const visitor = await this.players.get(this.db, viewerId);
    // Asked before the transaction: it uses the pool, which the transaction must not.
    const reward = await this.events.boost('caress_reward', CARESS_REWARD);
    const missionNotices: Notice[] = [];
    const result = await this.pets.mutate(eq(pets.id, petId), async (state, now, tx, row) => {
      this.assertVisitable(row.ownerId, viewerId, row.status);
      const change = applyAction(state, { type: 'visitorCaress' }, now, this.rules);
      const inserted = await tx
        .insert(interactions)
        .values({ actorId: viewerId, petId, kind: 'caress', day: this.players.today() })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) {
        throw new ConflictException({
          statusCode: 409,
          message: `Tu as déjà caressé ${state.name} aujourd’hui.`,
          code: 'already_caressed',
        });
      }
      await this.players.addCoins(tx, viewerId, reward);
      missionNotices.push(...(await this.missions.record(tx, viewerId, 'visit')));
      await this.activity.record(tx, row.ownerId, 'visit_caress', {
        visitorName: visitor.displayName,
        petName: state.name,
      });
      return change;
    });
    return {
      pet: visitorDto(result.row, result.ownerName, isAdmin),
      events: [],
      coins: await this.players.coinsOf(viewerId),
      notices: [
        { code: 'pet_happy', petName: result.row.state.name },
        { code: 'coins_earned', count: reward },
        ...missionNotices,
      ],
    };
  }

  /**
   * A visitor stops to talk to someone else's retired companion: it tells a story from its life
   * and the visitor earns a few coins. Once a day per companion; the owner is told in their feed.
   */
  async chat(viewerId: string, petId: string): Promise<RetiredChatResponse> {
    const visitor = await this.players.get(this.db, viewerId);
    const result = await this.pets.mutate(eq(pets.id, petId), async (state, now, tx, row) => {
      if (row.ownerId === viewerId) {
        throw new ForbiddenException({ statusCode: 403, code: 'own_pet' });
      }
      if (row.status !== 'retired') throw notFound();
      const today = this.players.today();
      const [already] = await tx
        .select({ id: interactions.id })
        .from(interactions)
        .where(
          and(
            eq(interactions.actorId, viewerId),
            eq(interactions.petId, petId),
            eq(interactions.kind, 'chat'),
            eq(interactions.day, today),
          ),
        );
      if (already) throw new ConflictException({ statusCode: 409, code: 'already_chatted' });
      await tx.insert(interactions).values({ actorId: viewerId, petId, kind: 'chat', day: today });
      await this.players.addCoins(tx, viewerId, this.rules.retiredChatCoins);
      await this.activity.record(tx, row.ownerId, 'retired_chat', {
        visitorName: visitor.displayName,
        petName: state.name,
      });
      const tale = tellTale(state, hashSeed(`${petId}:${viewerId}:${today}`));
      return { state, events: [], extra: tale };
    });
    const coins = this.rules.retiredChatCoins;
    return {
      tale: result.extra!,
      coins: await this.players.coinsOf(viewerId),
      notices: [{ code: 'coins_earned', count: coins }],
    };
  }

  async gift(
    viewerId: string,
    petId: string,
    item: ItemId,
    isAdmin = false,
  ): Promise<ActionResponse> {
    if (!isSnack(item)) {
      throw new ConflictException({
        statusCode: 409,
        code: 'not_giftable',
      });
    }
    const visitor = await this.players.get(this.db, viewerId);
    const missionNotices: Notice[] = [];
    const result = await this.pets.mutate(eq(pets.id, petId), async (state, now, tx, row) => {
      this.assertVisitable(row.ownerId, viewerId, row.status);
      const change = applyAction(state, { type: 'visitorTreat', item }, now, this.rules);
      if (!(await this.players.takeItem(tx, viewerId, item))) {
        throw new ConflictException({
          statusCode: 409,
          code: 'missing_item',
        });
      }
      await tx.insert(interactions).values({
        actorId: viewerId,
        petId,
        kind: 'gift',
        day: this.players.today(),
        itemId: item,
      });
      missionNotices.push(...(await this.missions.record(tx, viewerId, 'gift')));
      await this.activity.record(tx, row.ownerId, 'visit_gift', {
        visitorName: visitor.displayName,
        petName: state.name,
        item,
      });
      return change;
    });
    return {
      pet: visitorDto(result.row, result.ownerName, isAdmin),
      events: [],
      coins: await this.players.coinsOf(viewerId),
      notices: [{ code: 'gift_given', item, petName: result.row.state.name }, ...missionNotices],
    };
  }

  /** Medicine from a visitor for a sick pet in danger (the owner is told in their feed). */
  async rescue(
    viewerId: string,
    petId: string,
    item: ItemId,
    isAdmin = false,
  ): Promise<ActionResponse> {
    const visitor = await this.players.get(this.db, viewerId);
    const result = await this.pets.mutate(eq(pets.id, petId), async (state, now, tx, row) => {
      this.assertVisitable(row.ownerId, viewerId, row.status);
      const change = applyAction(state, { type: 'visitorMedicine', item }, now, this.rules);
      if (!(await this.players.takeItem(tx, viewerId, item))) {
        throw new ConflictException({
          statusCode: 409,
          code: 'missing_item',
        });
      }
      await this.activity.record(tx, row.ownerId, 'visit_rescue', {
        visitorName: visitor.displayName,
        petName: state.name,
        item,
      });
      return change;
    });
    return {
      pet: visitorDto(result.row, result.ownerName, isAdmin),
      events: [],
      coins: await this.players.coinsOf(viewerId),
      notices: [{ code: 'pet_rescued', item, petName: result.row.state.name }],
    };
  }

  private assertVisitable(ownerId: string, viewerId: string, status: string): void {
    if (ownerId === viewerId) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'own_pet',
      });
    }
    if (status !== 'alive') throw notFound();
  }

  private async chattedToday(executor: Executor, viewerId: string): Promise<Set<string>> {
    const rows = await executor
      .select({ petId: interactions.petId })
      .from(interactions)
      .where(
        and(
          eq(interactions.actorId, viewerId),
          eq(interactions.kind, 'chat'),
          eq(interactions.day, this.players.today()),
        ),
      );
    return new Set(rows.map((row) => row.petId));
  }

  private async caressedToday(executor: Executor, viewerId: string): Promise<Set<string>> {
    const rows = await executor
      .select({ petId: interactions.petId })
      .from(interactions)
      .where(
        and(
          eq(interactions.actorId, viewerId),
          eq(interactions.kind, 'caress'),
          eq(interactions.day, this.players.today()),
        ),
      );
    return new Set(rows.map((row) => row.petId));
  }
}

function notFound() {
  return new NotFoundException({
    statusCode: 404,
    code: 'no_pet',
  });
}

/** A companion as a visitor gets it back after an action: hidden metrics only for admins. */
function visitorDto(row: PetRow, ownerName: string, isAdmin: boolean): PetDto {
  const dto = toPetDto(row, ownerName);
  return isAdmin ? dto : { ...dto, state: redactForVisitor(dto.state) };
}
