/**
 * Core data types of a pet. A `PetState` is a plain JSON-serializable object:
 * the API stores it as-is (JSONB column) and the web app receives it as-is.
 * All timestamps are epoch milliseconds (real time).
 */

import type { UpgradeId } from './catalog.js';
import type { PetEffects } from './effects.js';
import type { RpgSheet } from './rpg.js';
import type { Wish, WishId } from './wishes.js';
import type { WalkZoneId } from './zones.js';

export const SPECIES = ['mochi', 'pyon', 'kumo', 'koro', 'nyao', 'toge', 'kame'] as const;
export type Species = (typeof SPECIES)[number];

/** Personality, rolled once per pet. Each one nudges the rules with a pro and a con (see `traits.ts`). */
export const TEMPERAMENTS = ['greedy', 'sleepy', 'cuddly', 'prankster', 'tidy', 'sturdy'] as const;
export type Temperament = (typeof TEMPERAMENTS)[number];

/** Coat pattern and eye style: purely cosmetic. */
export const PATTERNS = ['plain', 'spots', 'stripes', 'gradient'] as const;
export type Pattern = (typeof PATTERNS)[number];
export const EYES = ['round', 'sleepy', 'sparkle', 'sly'] as const;
export type Eyes = (typeof EYES)[number];

/** Hair on top of the head, chosen by the owner (see the `style` action). */
export const HAIRS = ['none', 'tuft', 'spiky', 'bob', 'long'] as const;
export type Hair = (typeof HAIRS)[number];

export interface PetTraits {
  temperament: Temperament;
  pattern: Pattern;
  eyes: Eyes;
  /** Absent = none. Not rolled: only the owner picks it. */
  hair?: Hair;
  /**
   * How long it lives, rolled once in [0, 1] (0.5 = average): it stretches or shortens the
   * stages after babyhood by up to `GameRules.lifespanSpread`. Absent = average.
   */
  longevity?: number;
}

export const STAGES = ['egg', 'baby', 'child', 'teen', 'adult', 'elder'] as const;
export type Stage = (typeof STAGES)[number];

/** Evolution branch, decided at each stage change from the care received. */
export const FORMS = ['radiant', 'gentle', 'rascal'] as const;
export type Form = (typeof FORMS)[number];

/** Food groups of the diet: a balanced diet mixes the healthy ones and goes easy on sweets. */
export const FOOD_GROUPS = ['grain', 'veg', 'protein', 'fruit', 'sweet'] as const;
export type FoodGroup = (typeof FOOD_GROUPS)[number];

/** What a pet falls ill with, decided by what made it ill. Each has its own medicine. */
export const ILLNESSES = ['infection', 'indigestion', 'weakness'] as const;
export type Illness = (typeof ILLNESSES)[number];

export const TRICKS = ['sit', 'spin', 'jump', 'highfive'] as const;
export type TrickId = (typeof TRICKS)[number];

export type PetStatus = 'alive' | 'gone' | 'retired';

/** All stats are in [0, 100], higher is better. */
export interface Stats {
  /** 0 = starving. */
  satiety: number;
  happiness: number;
  energy: number;
  hygiene: number;
  health: number;
  discipline: number;
}

/** Neglect conditions that turn into a care mistake when they last too long. */
export const NEEDS = ['hunger', 'sadness', 'mess', 'sickness'] as const;
export type Need = (typeof NEEDS)[number];

export interface NeedTracker {
  since: number;
  counted: boolean;
}

export interface Outing {
  startedAt: number;
  endsAt: number;
  /** Where it went. Absent on walks that began before zones existed (the meadow). */
  zone?: WalkZoneId;
}

export interface PetState {
  /** Shape version, to migrate stored states when the shape changes. */
  v: 1;
  name: string;
  species: Species;
  /** Hue (0-359) used to tint the pet. */
  color: number;
  /**
   * Rolled at creation and revealed at hatching: the API leaves it out while the pet is an egg.
   * Also absent on pets created before traits existed: `simulate()` backfills it
   * deterministically once they have hatched.
   */
  traits?: PetTraits;

  status: PetStatus;
  stage: Stage;
  form: Form | null;
  bornAt: number;
  stageStartedAt: number;
  /** When the pet left (status `gone` or `retired`). */
  endedAt: number | null;

  /** Last simulation tick. Always aligned on the simulation grid (see `stepMs`). */
  simulatedAt: number;

  stats: Stats;
  /** Arbitrary unit, purely cosmetic for now (overweight raises sickness risk). */
  weight: number;
  /** Affection between the pet and its owner (Nintendogs-like), 0-100. */
  bond: number;

  asleep: boolean;
  poops: number;
  nextPoopAt: number;

  sickSince: number | null;
  /** What it suffers from. Absent (or null) on pets that fell ill before illnesses existed. */
  illness?: Illness | null;
  /** Doses received so far (a fraction for the free care, see `GameRules.medicineDoses`). */
  medicineDoses: number;
  /** Free rations left in the bowl (see `bowlCapacity`). Absent = empty. */
  bowl?: number;
  /** The shop upgrades of its owner (see `upgrades.ts`). Absent = none. */
  upgrades?: UpgradeId[];
  /** The food groups of the latest meals and treats, oldest first (see `dietOf`). */
  diet?: FoodGroup[];
  /** Hours of exposure to sickness factors, see `sicknessThresholdHours`. */
  sicknessPressure: number;
  /**
   * Hidden neglect meter (game hours, see `neglectLeaveHours`): grows while a need has been left
   * unattended past the grace period, shrinks once the pet is looked after. Absent = 0.
   */
  neglect?: number;
  /** The long-sickness reminder (`sick_long`) was already sent for the current illness. */
  sickReminded?: boolean;
  /** Neglect already relieved by other players in the current game day (see `neglectHelp*`). */
  neglectHelped?: { since: number; hours: number };

  careMistakes: number;
  /** Care mistakes made during the current stage, used to pick the next form. */
  stageCareMistakes: number;
  needs: Record<Need, NeedTracker | null>;

  /** The pet is calling for attention without a real need (to scold). */
  tantrumSince: number | null;
  nextTantrumAt: number;

  outing: Outing | null;

  /** Training progress per trick, 0-100 (100 = mastered). */
  tricks: Record<TrickId, number>;
  lastCaressAt: number | null;
  /** When the owner last did something with the pet: it does not doze off right then. */
  lastInteractionAt?: number;
  /** Caresses that strengthened the bond on game day `day` (see `caressBondPerDay`). Absent = none. */
  affection?: { day: number; count: number };
  /** Games left before the pet is tired of playing, as of `playChargesAt`. Absent = full. */
  playCharges?: number;
  /** When `playCharges` was last settled (real ms); the quota refills from there. */
  playChargesAt?: number;
  /** When the pet was last praised (real ms). Absent (or null) = never. */
  lastPraiseAt?: number | null;

  equipped: string | null;
  /** The clothes worn (see `ClothingItem`). Absent (or null) = none. */
  outfit?: string | null;

  /** The owner switched the lights off for the night. Absent (or false) = lights on. */
  lightsOff?: boolean;

  /**
   * Vacation: since when the pet is paused (the simulation stands still, and `simulate()` ends
   * it by itself after `vacationMaxHours`). Absent (or null) = not on vacation.
   */
  vacationSince?: number | null;
  /** When the last vacation ended, for the cooldown before the next one. */
  vacationEndedAt?: number | null;
  /**
   * A vacation spent with one of the owner's retired companions (its pet id): shorter than a plain
   * vacation (`stayMaxHours`). The API checks the host; the engine only keeps it. Absent = none.
   */
  vacationHost?: string | null;
  /** Whether the host of the current stay retired neglected (see `retireNeglectFactor`). */
  vacationHostNeglected?: boolean;
  /**
   * The current pause is a paid week-end at the boarding house (see `boardingHours`): no stat is
   * lost, and it comes back better off, sometimes with items. Absent = a plain pause.
   */
  vacationBoarding?: boolean;
  /** When the last week-end at the boarding house began (real ms), for its cooldown. */
  boardedAt?: number;
  /**
   * A retired companion of the owner who came to help: the needs fall more slowly while it is
   * there (see `helperDecayFactor`). The API checks it; the engine only keeps it. Absent = none.
   */
  helper?: { id: string; name: string; neglected?: boolean };
  /** Retired while neglected: its stats and traits took the malus, and it passes on less. */
  retiredNeglected?: boolean;

  /** What the pet wishes for right now (see `wishes.ts`). Absent (or null) = nothing. */
  wish?: Wish | null;
  /** When the next wish may come. Absent = as soon as the pet is free. */
  nextWishAt?: number;
  /** The last wish, so that the next one is something else. */
  lastWish?: WishId | null;

  /** Age (in game days) of the last birthday party. Absent = never celebrated. */
  /** When the owner last made peace with a defiant pet (real ms), see `reconcileReady`. */
  lastReconcileAt?: number;
  /** When a defiant pet makes its next mischief (see `mischiefTick`). */
  nextMischiefAt?: number;
  /**
   * What it has learned that it keeps for good since it became an adult (see `maturity.ts`):
   * discipline and bond do not fray below these. Absent before adulthood.
   */
  consolidated?: { discipline: number; bond: number };
  /**
   * When the discipline last went up (real ms): the web app offers help when it has not for a
   * long while and stays low (see `needsDisciplineHelp`). Absent = never.
   */
  disciplineRaisedAt?: number;
  /** Wishes granted and faded over its life: the admin's measure of whether wishes are noise. */
  wishTally?: { granted: number; faded: number };
  celebratedAge?: number;
  /** Game day of its last quick wash by itself (see `selfWash`). */
  selfWashDay?: number;
  /** The last night it stayed up late on its own (see `staysUpLate`). */
  lateNight?: number;
  /** Game day of the last present it brought its owner (see `presentReady`). */
  presentDay?: number;

  /** Timed effects (caffeine, fatigue), see `effects.ts`. Absent = none. */
  effects?: PetEffects;

  /** Character sheet: experience, quests and walk log (see `rpg.ts`). Absent until the first gain. */
  rpg?: RpgSheet;
}

export type PetEventType =
  | 'hatched'
  | 'evolved'
  | 'pooped'
  | 'fell_ill'
  | 'sick_long'
  | 'cured'
  | 'care_mistake'
  | 'fell_asleep'
  | 'woke_up'
  | 'attention_call'
  | 'attention_ignored'
  | 'trick_level_up'
  | 'departed'
  | 'retired'
  | 'vacation_started'
  | 'vacation_ended'
  | 'boarding_find'
  | 'walk_event'
  | 'stat_up'
  | 'ate_from_bowl'
  | 'wish_made'
  | 'wish_granted'
  | 'wish_faded'
  | 'crashed'
  | 'mischief'
  | 'habit'
  | 'birthday'
  | 'present';

export interface PetEvent {
  type: PetEventType;
  at: number;
  data?: Record<string, string | number | boolean | null>;
}
