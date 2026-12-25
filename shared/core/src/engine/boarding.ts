import type { GameRules } from './rules.js';
import { gameHours } from './rules.js';
import { hashSeed, prng } from './traits.js';
import { STAGES, type PetEvent, type PetState } from './types.js';
import { DEFAULT_ZONE, rollFinds, WALK_ZONE_IDS, WALK_ZONES, zoneOpenTo } from './zones.js';

/**
 * The end of a week-end at the boarding house, at `at`, after `away` ms there: the pet was fed,
 * washed and cuddled, and taken for walks. Nothing is drawn at random: the walks' finds derive
 * from the pet and the start of the stay. Call it before the pet's dates are shifted. Mutates
 * `state`; the items are not the pet's, each is a `boarding_find` event for the server to hand over.
 */
export function applyBoarding(
  state: PetState,
  away: number,
  at: number,
  rules: GameRules,
  events: PetEvent[],
): void {
  const length = gameHours(rules, rules.boardingHours);
  const spent = Math.min(away, length);
  const share = length > 0 ? spent / length : 0;
  const gain = (value: number, amount: number) => Math.min(100, value + amount * share);
  const s = state.stats;
  const gains = rules.boardingGains;
  s.happiness = gain(s.happiness, gains.happiness);
  s.satiety = gain(s.satiety, gains.satiety);
  s.energy = gain(s.energy, gains.energy);
  s.hygiene = gain(s.hygiene, gains.hygiene);
  s.health = gain(s.health, gains.health);
  state.bond = gain(state.bond, gains.bond);
  if (share > 0) state.poops = 0;

  if (rules.boardingWalkHours <= 0) return;
  // The furthest zone open at its age (a baby is carried around the meadow).
  const zone =
    [...WALK_ZONE_IDS].reverse().find((id) => zoneOpenTo(WALK_ZONES[id], state.stage)) ??
    DEFAULT_ZONE;
  const walks = Math.floor(spent / gameHours(rules, rules.boardingWalkHours));
  for (let walk = 0; walk < walks; walk++) {
    const seed = hashSeed(`${state.name}:${state.bornAt}:${state.vacationSince}:${walk}`);
    for (const item of rollFinds(zone, prng(seed)).items) {
      events.push({ type: 'boarding_find', at, data: { item } });
    }
  }
}
