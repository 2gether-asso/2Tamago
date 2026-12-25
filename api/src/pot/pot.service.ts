import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, sql } from 'drizzle-orm';
import type { Database, Executor, Transaction } from '../database/database.js';
import { commonPot } from '../database/schema.js';

const POT_ID = 1;

/** The community pot. Writers pass their transaction so coins never get lost on the way. */
@Injectable()
export class PotService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async balance(executor: Executor = this.db): Promise<number> {
    const [row] = await executor.select().from(commonPot).where(eq(commonPot.id, POT_ID));
    return row?.balance ?? 0;
  }

  /** The balance, with the row locked until the transaction ends: what is read can be taken. */
  async lockBalance(tx: Transaction): Promise<number> {
    const [row] = await tx.select().from(commonPot).where(eq(commonPot.id, POT_ID)).for('update');
    return row?.balance ?? 0;
  }

  /** Takes coins out: at most what `lockBalance` just returned. */
  async take(tx: Transaction, amount: number): Promise<void> {
    await tx
      .update(commonPot)
      .set({ balance: sql`${commonPot.balance} - ${amount}` })
      .where(eq(commonPot.id, POT_ID));
  }

  async add(executor: Executor, amount: number): Promise<void> {
    await executor
      .insert(commonPot)
      .values({ id: POT_ID, balance: amount })
      .onConflictDoUpdate({
        target: commonPot.id,
        set: { balance: sql`${commonPot.balance} + ${amount}` },
      });
  }
}
