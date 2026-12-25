import { and, eq, type SQL } from 'drizzle-orm';
import { pets } from '../database/schema.js';

/**
 * The pet of a player that a request is about: the one it names, or else the one in the first
 * place (`PetsService` takes the latest pet of the lowest place matching the condition). Naming
 * someone else's pet matches nothing.
 */
export function ownPet(playerId: string, petId?: string): SQL {
  const mine = eq(pets.ownerId, playerId);
  return petId ? and(mine, eq(pets.id, petId))! : mine;
}

/** The same, among the living companions only. */
export function ownLivingPet(playerId: string, petId?: string): SQL {
  return and(ownPet(playerId, petId), eq(pets.status, 'alive'))!;
}
