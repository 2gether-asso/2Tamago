import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, sql } from 'drizzle-orm';
import type { Database, Executor } from '../database/database.js';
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
