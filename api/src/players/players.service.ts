import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  roomProblem,
  visibleRoom,
  wealthTax,
  type DecorId,
  type GameRules,
  type Heirloom,
  type ItemId,
  type Room,
} from '@2tamago/core';
import type { Inventory, PlayerDto, RoomBody } from '@2tamago/core/contracts';
import { and, eq, gt, gte, sql } from 'drizzle-orm';
import { AnnouncementService } from '../announcements/announcement.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { EventsService } from '../events/events.service.js';
import { PotService } from '../pot/pot.service.js';
import { GameRulesService } from '../game/game-rules.service.js';
import { Clock, dayOf } from '../common/clock.js';
import { AppConfig } from '../config/app-config.js';
import type { Database, Executor, Transaction } from '../database/database.js';
import { inventory, players, type PlayerRow } from '../database/schema.js';

export const DAILY_BONUS = 20;
/** Max coins earned per day by playing and training. */
export const DAILY_REWARD_CAP = 30;

export class NotEnoughCoinsError extends ConflictException {
  constructor() {
    super({ statusCode: 409, code: 'not_enough_coins' });
  }
}

/** Players, their coins and their inventory. */
@Injectable()
export class PlayersService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly activity: ActivityService,
    private readonly announcements: AnnouncementService,
    private readonly events: EventsService,
    private readonly rules: GameRulesService,
    private readonly pot: PotService,
  ) {}

  async upsertFromLogin(input: {
    discordId: string;
    displayName: string;
    avatarUrl: string | null;
  }): Promise<PlayerRow> {
    const [existing] = await this.db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.discordId, input.discordId));
    const [row] = await this.db
      .insert(players)
      .values({ ...input, discordName: input.displayName })
      .onConflictDoUpdate({
        target: players.discordId,
        set: {
          // A name an admin set stays, whatever Discord says.
          displayName: sql`case when ${players.nameLocked} then ${players.displayName} else ${input.displayName} end`,
          // Always kept, so that a player can go back to it after choosing their own name.
          discordName: input.displayName,
          avatarUrl: input.avatarUrl,
          lastSeenAt: new Date(),
        },
      })
      .returning();
    if (!existing) this.announcements.newPlayer(row!.displayName);
    return row!;
  }

  async get(executor: Executor, playerId: string): Promise<PlayerRow> {
    const [row] = await executor.select().from(players).where(eq(players.id, playerId));
    // A valid token for a deleted player.
    if (!row) throw new UnauthorizedException();
    return row;
  }

  /** Locks the player's row until the transaction ends. */
  async lock(tx: Transaction, playerId: string): Promise<void> {
    await tx.select({ id: players.id }).from(players).where(eq(players.id, playerId)).for('update');
  }

  async coinsOf(playerId: string): Promise<number> {
    return (await this.get(this.db, playerId)).coins;
  }

  toDto(row: PlayerRow, isAdmin: boolean): PlayerDto {
    return {
      id: row.id,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      coins: row.coins,
      isAdmin,
    };
  }

  /** Gives the daily bonus once per calendar day. Returns the coins given. */
  async claimDailyBonus(playerId: string, rules: GameRules): Promise<number> {
    const today = this.today();
    // Asked before the transaction: it uses the pool, which the transaction must not.
    const bonus = await this.events.boost('daily_bonus', DAILY_BONUS);
    return this.db.transaction(async (tx) => {
      const updated = await tx
        .update(players)
        .set({
          coins: sql`${players.coins} + ${bonus}`,
          lastDailyBonusDay: today,
          lastSeenAt: new Date(),
        })
        .where(
          and(
            eq(players.id, playerId),
            sql`${players.lastDailyBonusDay} is distinct from ${today}`,
          ),
        )
        .returning({ id: players.id, coins: players.coins });
      if (updated.length === 0) return 0;
      // The same day, the rich give back a share of what is above the threshold.
      const tax = wealthTax(updated[0]!.coins, rules);
      if (tax > 0) {
        await tx
          .update(players)
          .set({ coins: sql`${players.coins} - ${tax}` })
          .where(eq(players.id, playerId));
        await this.pot.add(tx, tax);
        await this.activity.record(tx, playerId, 'wealth_tax', {
          coins: tax,
          threshold: rules.wealthTaxThreshold,
        });
      }
      // The day is kept for the admin balance overview (daily players).
      await this.activity.record(tx, playerId, 'daily_bonus', { coins: bonus, day: today });
      return bonus;
    });
  }

  async addCoins(executor: Executor, playerId: string, amount: number): Promise<number> {
    const [row] = await executor
      .update(players)
      .set({ coins: sql`${players.coins} + ${amount}` })
      .where(eq(players.id, playerId))
      .returning({ coins: players.coins });
    if (!row) throw new NotFoundException();
    return row.coins;
  }

  /** Atomically spends coins, or throws `NotEnoughCoinsError`. */
  async spendCoins(executor: Executor, playerId: string, amount: number): Promise<number> {
    const [row] = await executor
      .update(players)
      .set({ coins: sql`${players.coins} - ${amount}` })
      .where(and(eq(players.id, playerId), gte(players.coins, amount)))
      .returning({ coins: players.coins });
    if (!row) throw new NotEnoughCoinsError();
    return row.coins;
  }

  /** Earns play/training coins, within the daily cap. Returns the coins actually given. */
  async earnCappedReward(executor: Executor, playerId: string, amount: number): Promise<number> {
    const today = this.today();
    const player = await this.get(executor, playerId);
    const earnedToday = player.rewardDay === today ? player.rewardCoins : 0;
    const given = Math.max(0, Math.min(amount, DAILY_REWARD_CAP - earnedToday));
    if (given === 0) return 0;
    await executor
      .update(players)
      .set({
        coins: sql`${players.coins} + ${given}`,
        rewardDay: today,
        rewardCoins: earnedToday + given,
      })
      .where(eq(players.id, playerId));
    return given;
  }

  async inventory(executor: Executor, playerId: string): Promise<Inventory> {
    const rows = await executor
      .select()
      .from(inventory)
      .where(and(eq(inventory.playerId, playerId), gt(inventory.quantity, 0)));
    return Object.fromEntries(rows.map((row) => [row.itemId, row.quantity]));
  }

  /** Keeps what a retired companion hands down, or clears it (`null`) once it has been used. */
  async setHeirloom(
    executor: Executor,
    playerId: string,
    heirloom: Heirloom | null,
  ): Promise<void> {
    await executor.update(players).set({ heirloom }).where(eq(players.id, playerId));
  }

  /** The player's room as it shows: what they no longer own is left out. */
  async room(executor: Executor, playerId: string): Promise<Room> {
    const player = await this.get(executor, playerId);
    const owned = await this.inventory(executor, playerId);
    return visibleRoom(player.room, (id) => (owned[id] ?? 0) > 0, this.rules.current);
  }

  /** Replaces the whole room: it can only hold decoration of the right place the player owns. */
  async setRoom(playerId: string, room: RoomBody): Promise<Room> {
    const owned = await this.inventory(this.db, playerId);
    const problem = roomProblem(room, (id: DecorId) => (owned[id] ?? 0) > 0, this.rules.current);
    if (problem === 'not_owned') {
      throw new ConflictException({ statusCode: 409, code: 'room_not_owned' });
    }
    if (problem) throw new ConflictException({ statusCode: 409, code: 'room_invalid' });
    await this.db.update(players).set({ room }).where(eq(players.id, playerId));
    return room;
  }

  async addItem(executor: Executor, playerId: string, itemId: ItemId, quantity = 1): Promise<void> {
    await executor
      .insert(inventory)
      .values({ playerId, itemId, quantity })
      .onConflictDoUpdate({
        target: [inventory.playerId, inventory.itemId],
        set: { quantity: sql`${inventory.quantity} + ${quantity}` },
      });
  }

  async hasItem(executor: Executor, playerId: string, itemId: ItemId): Promise<boolean> {
    const [row] = await executor
      .select({ quantity: inventory.quantity })
      .from(inventory)
      .where(and(eq(inventory.playerId, playerId), eq(inventory.itemId, itemId)));
    return (row?.quantity ?? 0) > 0;
  }

  /** Atomically removes one item. Returns false if the player has none. */
  async takeItem(executor: Executor, playerId: string, itemId: ItemId): Promise<boolean> {
    const updated = await executor
      .update(inventory)
      .set({ quantity: sql`${inventory.quantity} - 1` })
      .where(
        and(
          eq(inventory.playerId, playerId),
          eq(inventory.itemId, itemId),
          gt(inventory.quantity, 0),
        ),
      )
      .returning({ quantity: inventory.quantity });
    return updated.length > 0;
  }

  /** Atomically removes `quantity` of an item. Returns false (and removes nothing) if short. */
  async takeItems(
    executor: Executor,
    playerId: string,
    itemId: ItemId,
    quantity: number,
  ): Promise<boolean> {
    const updated = await executor
      .update(inventory)
      .set({ quantity: sql`${inventory.quantity} - ${quantity}` })
      .where(
        and(
          eq(inventory.playerId, playerId),
          eq(inventory.itemId, itemId),
          gte(inventory.quantity, quantity),
        ),
      )
      .returning({ quantity: inventory.quantity });
    return updated.length > 0;
  }

  today(): string {
    return dayOf(this.clock.now(), this.config.game.timezone);
  }
}
