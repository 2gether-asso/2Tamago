import { alertsOf, moodOf, type PetEvent, type PetEventType, type PetState } from '@2tamago/core';
import type { PetDto } from '@2tamago/core/contracts';
import type { PetRow } from '../database/schema.js';

/** An egg does not reveal its traits (coat, eyes, temperament): they are a surprise at hatching. */
export function concealUnhatched(state: PetState): PetState {
  if (state.stage !== 'egg') return state;
  const copy = { ...state };
  delete copy.traits;
  return copy;
}

/**
 * What a visitor may see of someone else's companion: the hidden metrics (energy, hygiene,
 * discipline, bond, care mistakes, lifespan) are blanked. The owner, the caretaker of a daycare
 * stay and admins get the whole state.
 */
export function redactForVisitor(state: PetState): PetState {
  const copy = structuredClone(state);
  copy.stats.energy = 0;
  copy.stats.hygiene = 0;
  copy.stats.discipline = 0;
  copy.bond = 0;
  copy.careMistakes = 0;
  copy.stageCareMistakes = 0;
  copy.sicknessPressure = 0;
  if (copy.traits) delete copy.traits.longevity;
  return copy;
}

export function toPetDto(row: PetRow, ownerName: string): PetDto {
  return {
    id: row.id,
    ownerId: row.ownerId,
    ownerName,
    state: concealUnhatched(row.state),
    mood: moodOf(row.state),
    alerts: alertsOf(row.state),
  };
}

/** Pet events worth a line in the owner's activity feed. */
const NOTABLE: ReadonlySet<PetEventType> = new Set([
  'hatched',
  'evolved',
  'fell_ill',
  'cured',
  'care_mistake',
  'trick_level_up',
  'departed',
  'retired',
  'vacation_ended',
  'boarding_find',
  'stat_up',
  'wish_granted',
  'crashed',
  'mischief',
  'habit',
  'birthday',
]);

export function notableEvents(events: PetEvent[]): PetEvent[] {
  return events.filter(
    (event) =>
      NOTABLE.has(event.type) ||
      // Walk events fill the journal: only the encounters of a quest are worth a line.
      (event.type === 'walk_event' && event.data?.kind === 'quest'),
  );
}
