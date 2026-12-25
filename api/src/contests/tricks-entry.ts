import { trickEntry, type PetState } from '@2tamago/core';
import { and, eq } from 'drizzle-orm';
import type { Executor } from '../database/database.js';
import { contestEntries } from '../database/schema.js';

/**
 * Saves what a companion scores now on its tricks entry of `week` (nothing if it has none). Called
 * whenever the pet is saved, so that the score kept once the week is over is not the one of the
 * last time someone looked at the board.
 */
export async function saveTricksScore(
  executor: Executor,
  week: string,
  petId: string,
  state: PetState,
): Promise<void> {
  await executor
    .update(contestEntries)
    .set(trickEntry(state))
    .where(
      and(
        eq(contestEntries.week, week),
        eq(contestEntries.kind, 'tricks'),
        eq(contestEntries.petId, petId),
      ),
    );
}
