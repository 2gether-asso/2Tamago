import type { Stage, Temperament } from './types.js';

/** The night of one stage: from `startHour` to `endHour` (hours of the game day, 0 to 23). */
export interface BedtimeWindow {
  startHour: number;
  endHour: number;
}

/** Rule multipliers a temperament can apply. Missing keys mean ×1. */
export interface TemperamentMods {
  satietyDecay: number;
  happinessDecay: number;
  energyDecay: number;
  hygieneDecay: number;
  /** Energy regained per hour while asleep. */
  energyRecovery: number;
  /** Health lost per hour while sick. */
  sickHealthLoss: number;
  /** Bond gained per caress. */
  caressBond: number;
  /** Delay between two tantrums (a lower value means more tantrums). */
  tantrumInterval: number;
}

/**
 * Every tunable number of the simulation. Durations are in *game hours*:
 * one game hour lasts `1 / timeScale` real hours, so `timeScale: 60` turns a
 * game day into 24 real minutes (handy in development).
 *
 * The API owns the rules and sends them to the web app (`GET /api/game/rules`),
 * so both sides run the exact same simulation.
 */
export interface GameRules {
  timeScale: number;
  /** Simulation resolution, in game minutes. */
  stepMinutes: number;

  /** How long each stage lasts. `null` = until the owner decides otherwise. */
  stageHours: Record<Stage, number | null>;
  /**
   * Each pet lives a bit longer or shorter than the average: its child, teen and adult stages are
   * stretched by a factor within 1 ± this value (0 = every pet ages alike).
   */
  lifespanSpread: number;
  /** Decay multiplier per stage (babies are needier). */
  stageNeediness: Record<Stage, number>;

  awakeDecayPerHour: { satiety: number; happiness: number; energy: number; hygiene: number };
  asleepDecayPerHour: { satiety: number; happiness: number; hygiene: number };
  energyRecoveryPerHour: number;
  /** Below this energy, an awake pet at home puts itself to bed (without being unhappy about it). */
  drowsyEnergy: number;
  /**
   * A pet nobody has looked after for this long (game hours) switches its own light off at night
   * when it is tired (or already napping) and sleeps until morning, so an owner who comes once a day does not find it worn out.
   * 0 turns it off.
   */
  aloneBedtimeHours: number;
  /**
   * Real seconds after an owner's action (or the start of a mini game) during which the pet does
   * not go to bed by itself, unless it is exhausted.
   */
  interactionGraceSeconds: number;
  disciplineDecayPerHour: number;
  /** How fast the bond frays when nobody looks after it, per game hour (before `frayByStage`). */
  bondDecayPerHour: number;
  /** Multiplier on discipline and bond decay per stage: the young fray fast, the adult slowly. */
  frayByStage: Record<Stage, number>;
  /** Multiplier on the delay between tantrums per stage (not for a prankster). */
  tantrumByStage: Record<Stage, number>;
  /** Share of its discipline and bond a pet keeps for good when it becomes an adult. */
  consolidationShare: number;
  /** A grown-up whose bond is below this is defiant (see `isDefiant`). */
  defiantBond: number;
  /** Game hours between two bits of mischief of a defiant pet. */
  mischiefIntervalHours: number;
  /** A defiant pet only half listens: training progress is multiplied by this. */
  defiantTrainFactor: number;
  /** Making peace with a defiant pet: the bond it gains, and the wait before the next try (game hours). */
  reconcileBond: number;
  reconcileCooldownHours: number;
  /**
   * The home screen offers help with discipline when it is below this and has not gone up for
   * `disciplineHelpHours` (game hours).
   */
  disciplineHelpBelow: number;
  disciplineHelpHours: number;
  hygieneLossPerPoopPerHour: number;

  /**
   * Free will of the grown-ups (see `habits.ts`): an adult or elder nobody has looked after for this
   * long (game hours) takes care of itself a little, and falls into bad habits. 0 turns it off.
   */
  habitAloneHours: number;
  /** The odds (0 to 1) of the bad habit, and those of a pet at or above `habitDiscipline`. */
  habitChance: number;
  habitDisciplinedChance: number;
  habitDiscipline: number;
  /** What a ration it only picks at gives: satiety, and weight. */
  snackSatiety: number;
  snackWeight: number;
  /** How long past its bedtime it stays up on a late night (game hours). */
  lateBedtimeHours: number;
  /** Below this hygiene it washes itself (once a day), and gains this much. */
  selfWashBelow: number;
  selfWashGain: number;
  /** Multiplier on the odds of a bad habit while a retired companion helps. */
  habitHelperFactor: number;

  poopIntervalHours: number;
  /** The share of the dirt from poops left with the vacuum robot of the shop. */
  vacuumRobotDirtFactor: number;
  maxPoops: number;

  /** Props standing in the player's room at once. */
  maxRoomProps: number;

  /** Hours of exposure to sickness factors before the pet falls ill. */
  sicknessThresholdHours: number;
  /**
   * Doses that cure a pet with no specific medicine: a syrup is worth 1, the free care
   * (`freeMedicineDose`) a fraction of it. The medicine of the right illness cures at once.
   */
  medicineDoses: number;
  /** What one free dose (no medicine in the bag) is worth, in doses. */
  freeMedicineDose: number;
  /** What a medicine for another illness is worth, in doses. */
  wrongMedicineDose: number;
  /** What a doctor's consultation costs, refunded by the common pot (see `consultationBill`). */
  consultationPrice: number;
  sickHealthLossPerHour: number;
  starvingHealthLossPerHour: number;
  healthRegenPerHour: number;
  overweightThreshold: number;
  /** Weight burnt per awake hour: a pet fed normally keeps a steady weight, treats make it fat. */
  metabolismPerHour: number;

  /** Satiety the free ration gives (a meal from the bag gives its own, bigger, amount). */
  freeMealSatiety: number;
  /** What a simple ration costs the owner, in coins (a meal from the bag is paid at the shop). */
  rationPrice: number;
  /** Coins a visitor earns by listening to a retired companion's story (once a day per companion). */
  retiredChatCoins: number;
  /**
   * Health at or below which a visitor can give medicine to someone else's sick companion (100: any
   * sick companion; 30 restores the old rule, only those in danger).
   */
  visitorMedicineHealthMax: number;
  /**
   * Wealth tax (a "Zucman tax"): once a day, a player holding more than `wealthTaxThreshold` coins
   * pays `wealthTaxRate` of the excess, which goes to the common pot. A rate of 0 turns it off.
   */
  wealthTaxThreshold: number;
  wealthTaxRate: number;
  /** Free rations the bowl holds: the pet eats from it by itself while nobody is around. */
  bowlCapacity: number;
  /** Rations it holds with the bigger bowl of the shop. */
  biggerBowlCapacity: number;
  /** Below this satiety, an awake pet at home eats a ration from its bowl. */
  bowlHungerSatiety: number;
  /** Satiety above which the pet refuses a meal: it is full. */
  fullSatiety: number;
  /** Eating a treat while at or above `fullSatiety` makes it put on this much weight more. */
  overfeedWeight: number;
  /** How many of the latest meals and treats the diet balance looks at. */
  dietWindow: number;
  /** Health regeneration multiplier with a balanced diet. */
  balancedRegenFactor: number;

  /** A need left unattended for this long becomes a care mistake. */
  mistakeGraceHours: number;
  /**
   * Hidden neglect meter: each need left unattended past `mistakeGraceHours` (hunger, sadness,
   * mess, sickness) adds 1 per hour; with none, it falls by `neglectRecoveryPerHour`. At
   * `neglectLeaveHours` the pet leaves (when departure is enabled), even with health left.
   * 0 turns the meter off: only health 0 makes the pet leave.
   */
  neglectLeaveHours: number;
  /**
   * A pet still sick this long (game hours) after falling ill is a good moment to remind its owner:
   * the engine emits one `sick_long` event per illness. 0 turns it off.
   */
  sickReminderHours: number;
  /**
   * What another player's care (a caress, a treat or a medicine given to someone else's pet)
   * takes off the neglect meter, in hours, and the most that can be taken off per game day
   * overall. Help slows neglect but never stops it: keep the daily cap below what one ignored
   * need adds in a day (24). 0 turns the help off.
   */
  neglectHelpHours: number;
  neglectHelpMaxPerDay: number;
  neglectRecoveryPerHour: number;

  tantrumIntervalHours: number;
  /** How long a tantrum waits for an answer before it counts as ignored. */
  tantrumWindowHours: number;
  /** Discipline lost when a tantrum is ignored. */
  tantrumIgnoredDiscipline: number;
  /** Discipline gained by a training session: a trained pet is a disciplined pet. */
  trainDiscipline: number;
  /** Energy spent by a gentle / normal / intense training session. */
  trainEnergy: readonly [number, number, number];
  /** Progress multiplier of a gentle / normal / intense session (the harder, the more it teaches). */
  trainGain: readonly [number, number, number];
  /** Caresses of a game day that strengthen the bond; the ones after only cheer the pet up. */
  caressBondPerDay: number;
  /** Charm experience from each of those caresses. */
  caressCharmXp: number;

  outingHours: number;

  /** How long a dose of caffeine lasts (game hours); another drink restarts it. */
  caffeineHours: number;
  /** Highest caffeine intensity ("Caffeine V"). */
  caffeineMaxLevel: number;
  /** Share of the energy burn saved per caffeine level. */
  caffeineSavings: number;
  /** Fatigue duration per level (game hours) once the caffeine is gone. */
  fatigueHoursPerLevel: number;
  /** Extra share of the energy burn per fatigue level. */
  fatigueWaste: number;

  /** A vacation ends by itself after this long (game hours): the pet is not left frozen for good. */
  vacationMaxHours: number;
  /** A stay with a retired companion ends by itself after this long (game hours). */
  stayMaxHours: number;
  /**
   * A stay with a retired companion is not an empty pause: the old one passes on its calm. When it
   * lasts at least `stayBonusMinHours` (game hours), the pet comes back cheered up, a bit more
   * disciplined and closer to its owner.
   */
  stayBonusMinHours: number;
  stayBonusHappiness: number;
  stayBonusDiscipline: number;
  stayBonusBond: number;
  /**
   * The share of the need decay a retired companion who comes to help takes away: strong for the
   * young (baby, child, teen), weak for the grown-ups (adult, elder).
   */
  helperYoungRelief: number;
  helperAdultRelief: number;
  /**
   * A companion is frozen as it is when it retires. If it was neglected then (sick, a need left
   * unattended, or satiety / happiness / hygiene / health under `retireWellbeingMin`), its
   * happiness, health, discipline, bond and longevity are multiplied by `retireNeglectFactor`,
   * and it passes on that share of what it would have (heirloom, stay bonus).
   */
  retireWellbeingMin: number;
  retireNeglectFactor: number;
  /** After a vacation, this long (game hours) before the next one can start. */
  vacationCooldownHours: number;
  /**
   * A paid week-end at the boarding house: the pet is paused like on vacation for at most
   * `boardingHours`, for `boardingPrice` coins, and no sooner than `boardingCooldownHours` after
   * the last one began.
   */
  boardingHours: number;
  boardingPrice: number;
  boardingCooldownHours: number;
  /** What the pet gains over a whole stay (in proportion to the time spent there). */
  boardingGains: {
    happiness: number;
    satiety: number;
    energy: number;
    hygiene: number;
    health: number;
    bond: number;
  };
  /** The pet is taken for one walk, and may bring back an item, every this many game hours. */
  boardingWalkHours: number;
  /** Minimum real seconds between two effective caresses. */
  caressCooldownSeconds: number;
  /** Games in a row before the pet is tired of playing. */
  playMaxCharges: number;
  /** Real seconds to get one game back. */
  playRefillSeconds: number;
  /** Minimum real seconds between two praises. */
  praiseCooldownSeconds: number;

  /**
   * When health reaches 0: `true` the pet leaves for good (status `gone`),
   * `false` it stays at 1 health point forever (a gentler mode).
   */
  departureEnabled: boolean;

  /**
   * Whether players may buy a second place and raise two companions at once. Off: no new purchase
   * and no second adoption; the second companions that exist stay.
   */
  secondPetEnabled: boolean;

  /**
   * What each temperament changes. The defaults give each one a pro and a con (a test enforces
   * it); an admin is free to break that. A multiplier cannot be removed by an override, only set
   * to 1.
   */
  temperaments: Record<Temperament, Partial<TemperamentMods>>;

  /**
   * The day/night cycle of the game clock (game hours, see `dayHour`). Between `startHour` and
   * `endHour` it is night; equal hours mean there is no night. Each stage can have its own
   * bedtime in `stages` (babies go to bed earlier than adults), the top-level hours apply to the
   * stages not listed. A pet awake at night with the lights on is restless: its happiness falls
   * `awakeHappinessFactor` times faster. With the lights off it goes to sleep, and stays asleep
   * until morning.
   */
  night: {
    startHour: number;
    endHour: number;
    /** Bedtime of each stage (the hours of the night as that stage lives it). */
    stages: Partial<Record<Stage, BedtimeWindow>>;
    /** Hours before bedtime when the lights may already go off (see `isBedtime`). */
    tuckInHours: number;
    /** Hours added to UTC to get the local hour (the API derives it from `GAME_TIMEZONE`). */
    clockOffsetHours: number;
    awakeHappinessFactor: number;
  };

  /**
   * Tricks contest: entries with the same score are told apart by their behaviour (`manners`, 0 to
   * 200) only across steps of this size; within one, the first to enter stays ahead.
   */
  contestMannersStep: number;

  /** Safety cap on the number of steps simulated in one call. */
  maxStepsPerSimulation: number;
}

export const DEFAULT_RULES: GameRules = {
  timeScale: 1,
  stepMinutes: 5,

  stageHours: { egg: 0.1, baby: 12, child: 72, teen: 96, adult: 360, elder: null },
  lifespanSpread: 0.25,
  stageNeediness: { egg: 0, baby: 1.5, child: 1.2, teen: 1, adult: 0.9, elder: 1.1 },

  awakeDecayPerHour: { satiety: 3, happiness: 2, energy: 5, hygiene: 2 },
  asleepDecayPerHour: { satiety: 1.5, happiness: 0.5, hygiene: 0.5 },
  energyRecoveryPerHour: 12,
  drowsyEnergy: 15,
  aloneBedtimeHours: 4,
  interactionGraceSeconds: 120,
  disciplineDecayPerHour: 0.3,
  bondDecayPerHour: 0.05,
  frayByStage: { egg: 0, baby: 1, child: 1.3, teen: 1.1, adult: 0.3, elder: 0.2 },
  tantrumByStage: { egg: 1, baby: 1, child: 1, teen: 1, adult: 2, elder: 1 },
  consolidationShare: 0.6,
  defiantBond: 25,
  mischiefIntervalHours: 8,
  defiantTrainFactor: 0.5,
  reconcileBond: 6,
  reconcileCooldownHours: 4,
  disciplineHelpBelow: 25,
  disciplineHelpHours: 24,
  hygieneLossPerPoopPerHour: 1.5,

  habitAloneHours: 6,
  habitChance: 0.67,
  habitDisciplinedChance: 0.33,
  habitDiscipline: 50,
  snackSatiety: 12,
  snackWeight: 2,
  lateBedtimeHours: 3,
  selfWashBelow: 40,
  selfWashGain: 20,
  habitHelperFactor: 0.5,

  poopIntervalHours: 8,
  vacuumRobotDirtFactor: 0.5,
  maxPoops: 4,

  maxRoomProps: 6,

  sicknessThresholdHours: 4,
  medicineDoses: 2,
  freeMedicineDose: 0.5,
  wrongMedicineDose: 0.5,
  consultationPrice: 30,
  sickHealthLossPerHour: 1,
  starvingHealthLossPerHour: 1.5,
  healthRegenPerHour: 2,
  overweightThreshold: 40,
  metabolismPerHour: 0.25,

  freeMealSatiety: 20,
  rationPrice: 5,
  retiredChatCoins: 3,
  visitorMedicineHealthMax: 100,
  wealthTaxThreshold: 500,
  wealthTaxRate: 0.05,
  bowlCapacity: 2,
  biggerBowlCapacity: 4,
  bowlHungerSatiety: 35,
  fullSatiety: 80,
  overfeedWeight: 2,
  dietWindow: 6,
  balancedRegenFactor: 1.5,

  mistakeGraceHours: 1,
  neglectLeaveHours: 72,
  sickReminderHours: 6,
  neglectHelpHours: 2,
  neglectHelpMaxPerDay: 8,
  neglectRecoveryPerHour: 2,

  tantrumIntervalHours: 10,
  tantrumWindowHours: 3,
  tantrumIgnoredDiscipline: 4,
  trainDiscipline: 4,
  trainEnergy: [5, 8, 12],
  trainGain: [0.7, 1, 1.3],
  caressBondPerDay: 10,
  caressCharmXp: 2,

  outingHours: 0.5,

  caffeineHours: 4,
  caffeineMaxLevel: 5,
  caffeineSavings: 0.15,
  fatigueHoursPerLevel: 2,
  fatigueWaste: 0.25,

  vacationMaxHours: 24 * 14,
  stayMaxHours: 24,
  stayBonusMinHours: 6,
  stayBonusHappiness: 25,
  stayBonusDiscipline: 8,
  stayBonusBond: 3,
  helperYoungRelief: 0.4,
  helperAdultRelief: 0.15,
  retireWellbeingMin: 40,
  retireNeglectFactor: 0.5,
  vacationCooldownHours: 24 * 7,
  boardingHours: 48,
  boardingPrice: 250,
  boardingCooldownHours: 24 * 7,
  boardingGains: { happiness: 30, satiety: 20, energy: 30, hygiene: 40, health: 10, bond: 5 },
  boardingWalkHours: 24,
  caressCooldownSeconds: 15,
  playMaxCharges: 3,
  playRefillSeconds: 1800,
  praiseCooldownSeconds: 1800,

  departureEnabled: true,
  secondPetEnabled: false,

  temperaments: {
    greedy: { satietyDecay: 1.3, happinessDecay: 0.85 },
    sleepy: { energyDecay: 1.3, energyRecovery: 1.3 },
    cuddly: { caressBond: 1.5, happinessDecay: 1.2 },
    prankster: { tantrumInterval: 0.7, satietyDecay: 0.85 },
    tidy: { hygieneDecay: 0.7, energyDecay: 1.15 },
    sturdy: { sickHealthLoss: 0.7, satietyDecay: 1.15 },
  },

  night: {
    startHour: 21,
    endHour: 7,
    stages: {
      baby: { startHour: 19, endHour: 8 },
      child: { startHour: 20, endHour: 7 },
      teen: { startHour: 21, endHour: 7 },
      adult: { startHour: 22, endHour: 7 },
      elder: { startHour: 21, endHour: 8 },
    },
    tuckInHours: 3,
    clockOffsetHours: 0,
    awakeHappinessFactor: 1.5,
  },

  contestMannersStep: 10,
  maxStepsPerSimulation: 200_000,
};

export function withRules(overrides: Partial<GameRules> = {}): GameRules {
  return { ...DEFAULT_RULES, ...overrides };
}

/** Rules that cannot change while pets live: they would rewrite every pet's timeline. */
export type FixedRuleKey = 'timeScale' | 'stepMinutes' | 'maxStepsPerSimulation';

/**
 * Tunings an admin may change at runtime. Object-valued rules are overridden key by key, so
 * `{ stageHours: { baby: 6 } }` keeps the other stages as they are.
 */
export type RulesOverrides = {
  [K in Exclude<keyof GameRules, FixedRuleKey>]?: DeepPartial<GameRules[K]>;
};

type DeepPartial<T> = T extends object ? { [P in keyof T]?: DeepPartial<T[P]> } : T;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Merges `override` into `base` key by key, at any depth. Other values replace. */
function merge(base: unknown, override: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(override)) return override;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value !== undefined) merged[key] = merge(base[key], value);
  }
  return merged;
}

/** `base` with the overrides applied (pure: `base` is left untouched). */
export function applyRulesOverrides(base: GameRules, overrides: RulesOverrides): GameRules {
  return merge(base, overrides) as GameRules;
}

const HOUR_MS = 3_600_000;

/** Real milliseconds in `hours` game hours. */
export function gameHours(rules: GameRules, hours: number): number {
  return (hours * HOUR_MS) / rules.timeScale;
}

/** Real milliseconds between two simulation ticks. */
export function stepMs(rules: GameRules): number {
  return gameHours(rules, rules.stepMinutes / 60);
}

/** Last grid tick at or before `time`. */
export function alignToGrid(rules: GameRules, time: number): number {
  const step = stepMs(rules);
  return Math.floor(time / step) * step;
}
