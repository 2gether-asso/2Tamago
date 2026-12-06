import { QUESTS, QUEST_IDS } from './rpg.js';
import { TRICKS, type Form, type PetState, type TrickId } from './types.js';
import type { WalkZoneId } from './zones.js';
import type { QuestId } from './rpg.js';

/**
 * What a retired companion tells a visitor who stops to talk. The engine only picks the story
 * and its data: the sentence is written by the web app (`retired.tale_<id>`), in both languages.
 */
export type RetiredTale =
  /** Its best trick (needs real progress on it). */
  | { id: 'trick'; trick: TrickId }
  /** The place it walked to the most. */
  | { id: 'zone'; zone: WalkZoneId }
  /** A quest it saw through. */
  | { id: 'quest'; quest: QuestId }
  /** What it grew into (any companion that took a form). */
  | { id: 'form'; form: Form }
  /** Always possible: the early days. */
  | { id: 'youth' };

export type RetiredTaleId = RetiredTale['id'];
export const RETIRED_TALE_IDS = ['trick', 'zone', 'quest', 'form', 'youth'] as const;

/** Progress on a trick (of 100) before the companion is proud of it. */
const PROUD_TRICK = 50;

/** The stories this companion can tell, from what it lived. */
export function availableTales(state: PetState): RetiredTale[] {
  const tales: RetiredTale[] = [];
  const best = TRICKS.reduce((a, b) => (state.tricks[b] > state.tricks[a] ? b : a));
  if (state.tricks[best] >= PROUD_TRICK) tales.push({ id: 'trick', trick: best });

  const visits = new Map<WalkZoneId, number>();
  for (const entry of state.rpg?.history ?? []) {
    visits.set(entry.zone, (visits.get(entry.zone) ?? 0) + 1);
  }
  const favorite = [...visits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (favorite) tales.push({ id: 'zone', zone: favorite });

  for (const quest of QUEST_IDS) {
    if ((state.rpg?.quests[quest] ?? 0) >= QUESTS[quest].steps) {
      tales.push({ id: 'quest', quest });
    }
  }
  if (state.form) tales.push({ id: 'form', form: state.form });
  tales.push({ id: 'youth' });
  return tales;
}

/**
 * The story told on a given occasion: the same companion tells the same one for the same `seed`
 * (the server derives it from the visitor and the day), another one on another day.
 */
export function tellTale(state: PetState, seed: number): RetiredTale {
  const tales = availableTales(state);
  return tales[seed % tales.length]!;
}
