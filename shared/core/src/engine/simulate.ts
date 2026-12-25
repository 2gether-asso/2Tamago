import { alignToGrid, gameHours, stepMs, type GameRules } from './rules.js';
import { dietOf } from './diet.js';
import { isBedtime, isNight } from './night.js';
import { isAway } from './outing.js';
import { applyBoarding } from './boarding.js';
import { helperDecayFactor } from './helper.js';
import { selfWash, snackOnRation, staysUpLate, upLate } from './habits.js';
import { poopDirtFactor } from './upgrades.js';
import { consolidate, frayFactor, mischiefTick, tantrumDelay } from './maturity.js';
import { energyBurnFactor, shiftEffects, tickEffects } from './effects.js';
import { lifespanFactor, modOf, traitsOf } from './traits.js';
import { WISH, wishTick } from './wishes.js';
import {
  STAGES,
  type Form,
  type Illness,
  type Need,
  type PetEvent,
  type PetState,
  type Stage,
  type Stats,
} from './types.js';

export interface SimulationResult {
  state: PetState;
  events: PetEvent[];
}

/**
 * Advances a pet to `now`. Pure and deterministic: the result only depends on
 * the input state, `now` and the rules. Ticks are aligned on an absolute grid,
 * so simulating in one go or in many small calls gives the same result. That is
 * what lets the web app predict the pet between two API calls.
 */
export function simulate(input: PetState, now: number, rules: GameRules): SimulationResult {
  const state = structuredClone(input);
  const events: PetEvent[] = [];
  // An egg keeps its traits hidden (the API may not send them): they appear at hatching.
  if (state.stage !== 'egg') state.traits = traitsOf(state);
  if (state.status !== 'alive') return { state, events };

  if (state.vacationSince != null) {
    // Paused: nothing happens, until the vacation reaches its limit and ends by itself.
    const limit = state.vacationSince + gameHours(rules, pauseMaxHours(state, rules));
    if (now < limit) return { state, events };
    endVacation(state, limit, rules, events, true);
  }

  const step = stepMs(rules);
  const target = alignToGrid(rules, now);
  let t = alignToGrid(rules, state.simulatedAt);
  let steps = 0;

  while (t + step <= target && steps < rules.maxStepsPerSimulation) {
    t += step;
    steps++;
    tick(state, t, rules, events);
    if (state.status !== 'alive') break;
  }
  state.simulatedAt = state.status === 'alive' ? Math.max(t, state.simulatedAt) : t;
  return { state, events };
}

/** How long the current pause may last, in game hours. */
export function pauseMaxHours(
  state: Pick<PetState, 'vacationHost' | 'vacationBoarding'>,
  rules: Pick<GameRules, 'boardingHours' | 'stayMaxHours' | 'vacationMaxHours'>,
): number {
  if (state.vacationBoarding) return rules.boardingHours;
  return state.vacationHost ? rules.stayMaxHours : rules.vacationMaxHours;
}

/**
 * Brings the pet back from vacation at `at`. The time spent away did not count: every date the
 * pet is waiting for (growth, poop, tantrum, sickness…) moves by as much, so nothing is due
 * the moment it comes back.
 */
export function endVacation(
  state: PetState,
  at: number,
  rules: GameRules,
  events: PetEvent[],
  automatic: boolean,
): void {
  const away = Math.max(0, at - (state.vacationSince ?? at));
  const boarding = !!state.vacationBoarding;
  const finds: PetEvent[] = [];
  if (boarding) applyBoarding(state, away, at, rules, finds);
  shiftClocks(state, away);
  // A long enough stay with a retired companion does the pet good (a plain vacation does not).
  const stayBonus = !!state.vacationHost && away >= gameHours(rules, rules.stayBonusMinHours);
  if (stayBonus) {
    // A host that retired neglected passes on less.
    const share = state.vacationHostNeglected ? rules.retireNeglectFactor : 1;
    state.stats.happiness = clamp(state.stats.happiness + rules.stayBonusHappiness * share);
    state.stats.discipline = clamp(state.stats.discipline + rules.stayBonusDiscipline * share);
    state.bond = clamp(state.bond + rules.stayBonusBond * share);
  }
  state.simulatedAt = Math.max(state.simulatedAt, alignToGrid(rules, at));
  state.vacationSince = null;
  state.vacationHost = null;
  state.vacationHostNeglected = undefined;
  // The paid week-end has its own cooldown: it does not use up the free vacation's.
  if (boarding) delete state.vacationBoarding;
  else state.vacationEndedAt = at;
  events.push({
    type: 'vacation_ended',
    at,
    data: { automatic, ...(stayBonus && { stay: true }), ...(boarding && { boarding: true }) },
  });
  events.push(...finds);
}

/**
 * Pushes every date of the pet `away` ms later: the time spent paused (vacation) did not count.
 */
function shiftClocks(state: PetState, away: number): void {
  // `MAX_SAFE_INTEGER` stands for "never" (an egg has no poop to wait for).
  const later = (time: number) => (time >= Number.MAX_SAFE_INTEGER ? time : time + away);
  state.bornAt += away;
  state.stageStartedAt += away;
  if (state.nextMischiefAt !== undefined) state.nextMischiefAt += away;
  if (state.disciplineRaisedAt != null) state.disciplineRaisedAt += away;
  if (state.lastInteractionAt !== undefined) state.lastInteractionAt += away;
  shiftEffects(state, away);
  state.nextPoopAt = later(state.nextPoopAt);
  state.nextTantrumAt = later(state.nextTantrumAt);
  if (state.sickSince !== null) state.sickSince += away;
  if (state.tantrumSince !== null) state.tantrumSince += away;
  if (state.nextWishAt != null) state.nextWishAt += away;
  if (state.wish)
    state.wish = { ...state.wish, since: state.wish.since + away, until: state.wish.until + away };
  for (const tracker of Object.values(state.needs)) {
    if (tracker) tracker.since += away;
  }
}

function tick(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  const dtH = rules.stepMinutes / 60;

  if (state.stage === 'egg') {
    if (t - state.stageStartedAt >= gameHours(rules, rules.stageHours.egg ?? 0)) {
      hatch(state, t, rules);
      events.push({ type: 'hatched', at: t, data: { temperament: traitsOf(state).temperament } });
    }
    return;
  }

  const night = isNight(rules, t, state.stage);
  tickEffects(state, t, rules, events);
  decay(state, t, dtH, rules, night);
  eatFromBowl(state, t, rules, events);
  selfWash(state, t, rules, events);
  sleepCycle(state, t, isBedtime(rules, t, state.stage), rules, events);
  poop(state, t, rules, events);
  sickness(state, t, dtH, rules, events);
  health(state, t, dtH, rules, events);
  if (state.status !== 'alive') return;
  careMistakes(state, t, rules, events);
  sickReminder(state, t, rules, events);
  neglect(state, t, dtH, rules, events);
  if (state.status !== 'alive') return;
  tantrum(state, t, rules, events);
  wishTick(state, t, rules, events);
  mischiefTick(state, t, rules, events);
  aging(state, t, rules, events);
}

function hatch(state: PetState, t: number, rules: GameRules): void {
  state.stage = 'baby';
  state.stageStartedAt = t;
  state.stats = {
    satiety: 60,
    happiness: 60,
    energy: 80,
    hygiene: 100,
    health: 100,
    discipline: 0,
  };
  state.nextPoopAt = t + gameHours(rules, rules.poopIntervalHours);
  state.nextTantrumAt = t + tantrumDelay(state, rules);
  state.nextWishAt = t + gameHours(rules, WISH.firstAfterHatchHours);
}

function decay(state: PetState, t: number, dtH: number, rules: GameRules, night: boolean): void {
  const s = state.stats;
  // A retired companion who came to help takes a share of every loss of need.
  const helped = helperDecayFactor(state, rules);
  const k = rules.stageNeediness[state.stage] * helped * dtH;
  const messLoss =
    state.poops * rules.hygieneLossPerPoopPerHour * poopDirtFactor(state, rules) * helped * dtH;
  const satietyK = k * modOf(state, rules, 'satietyDecay');
  // Awake at night with the lights on (and not out for a walk): restless.
  const restless = night && !state.lightsOff && !state.asleep && !isAway(state, t);
  const happinessK =
    k * modOf(state, rules, 'happinessDecay') * (restless ? rules.night.awakeHappinessFactor : 1);
  const hygieneK = k * modOf(state, rules, 'hygieneDecay');
  if (state.asleep) {
    const d = rules.asleepDecayPerHour;
    s.satiety -= d.satiety * satietyK;
    s.happiness -= d.happiness * happinessK;
    s.hygiene -= d.hygiene * hygieneK + messLoss;
    s.energy += rules.energyRecoveryPerHour * modOf(state, rules, 'energyRecovery') * dtH;
  } else {
    const d = rules.awakeDecayPerHour;
    s.satiety -= d.satiety * satietyK;
    s.happiness -= d.happiness * happinessK;
    s.hygiene -= d.hygiene * hygieneK + messLoss;
    s.energy -= d.energy * k * modOf(state, rules, 'energyDecay') * energyBurnFactor(state, rules);
    // Being up and about burns a little: normal meals keep the weight steady.
    state.weight = Math.max(MIN_WEIGHT, state.weight - rules.metabolismPerHour * dtH);
  }
  const fray = frayFactor(state, rules) * dtH;
  const floor = state.consolidated ?? { discipline: 0, bond: 0 };
  s.discipline = Math.max(
    Math.min(floor.discipline, s.discipline),
    s.discipline - rules.disciplineDecayPerHour * fray,
  );
  state.bond = Math.max(
    Math.min(floor.bond, state.bond),
    state.bond - rules.bondDecayPerHour * fray,
  );
  clampStats(s);
}

/** Hungry and alone: it helps itself to a ration from its bowl, if there is one left. */
function eatFromBowl(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  if (!state.bowl || state.asleep || isAway(state, t)) return;
  if (state.stats.satiety >= rules.bowlHungerSatiety) return;
  // Left to itself, a grown-up sometimes snacks instead of eating properly.
  if (snackOnRation(state, t, rules, events)) return;
  state.bowl -= 1;
  state.stats.satiety = clamp(state.stats.satiety + rules.freeMealSatiety);
  state.weight += 1;
  events.push({ type: 'ate_from_bowl', at: t, data: { left: state.bowl } });
}

/**
 * Night, nobody has come for `aloneBedtimeHours`, and it is tired (or napping already): it does not
 * wait to be tucked in. A grown-up still awake may first stay up late (see `staysUpLate`).
 */
function goesToBedAlone(state: PetState, t: number, rules: GameRules, events: PetEvent[]): boolean {
  if (rules.aloneBedtimeHours <= 0 || !isNight(rules, t, state.stage)) return false;
  const seen = state.lastInteractionAt;
  if (!state.asleep && state.stats.energy >= ALONE_BEDTIME_ENERGY) return false;
  if (seen !== undefined && t - seen < gameHours(rules, rules.aloneBedtimeHours)) return false;
  return state.asleep || !staysUpLate(state, t, rules, events);
}

function sleepCycle(
  state: PetState,
  t: number,
  /** Night, or the hours just before it when the pet may be tucked in (see `isBedtime`). */
  sleepHours: boolean,
  rules: GameRules,
  events: PetEvent[],
): void {
  // Sunrise: the lights come back on by themselves.
  if (state.lightsOff && !sleepHours) state.lightsOff = false;
  if (!state.lightsOff && !isAway(state, t) && goesToBedAlone(state, t, rules, events))
    state.lightsOff = true;
  const bedtime = sleepHours && state.lightsOff === true;
  if (state.asleep) {
    // With the lights off at night, it sleeps on until morning even with full energy.
    if (state.stats.energy >= 100 && !bedtime) {
      state.asleep = false;
      events.push({ type: 'woke_up', at: t });
    }
  } else if (!isAway(state, t)) {
    if (state.stats.energy <= 0) {
      // Exhausted: falls asleep on its own, and is not happy about it.
      state.asleep = true;
      state.stats.happiness = clamp(state.stats.happiness - 10);
      events.push({ type: 'fell_asleep', at: t, data: { exhausted: true } });
    } else if (busyWithOwner(state, t, rules)) {
      // Someone is taking care of it right now: it does not doze off in the middle of it.
    } else if (state.stats.energy <= rules.drowsyEnergy) {
      // Drowsy: goes to bed on its own before collapsing, like a Sim would.
      state.asleep = true;
      events.push({ type: 'fell_asleep', at: t, data: { exhausted: false, drowsy: true } });
    } else if (bedtime) {
      state.asleep = true;
      events.push({ type: 'fell_asleep', at: t, data: { exhausted: false, bedtime: true } });
    }
  }
}

/** The owner did something with the pet a moment ago (see `rules.interactionGraceSeconds`). */
function busyWithOwner(state: PetState, t: number, rules: GameRules): boolean {
  return (
    state.lastInteractionAt != null &&
    t - state.lastInteractionAt < rules.interactionGraceSeconds * 1000
  );
}

function poop(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  if (t < state.nextPoopAt) return;
  // Pets only poop when awake and at home; the timer waits otherwise (and on a late night).
  if (state.asleep || isAway(state, t) || upLate(state, t, rules)) return;
  state.nextPoopAt = t + gameHours(rules, rules.poopIntervalHours);
  if (state.poops < rules.maxPoops) {
    state.poops++;
    events.push({ type: 'pooped', at: t });
  }
}

function sickness(
  state: PetState,
  t: number,
  dtH: number,
  rules: GameRules,
  events: PetEvent[],
): void {
  if (state.sickSince !== null) return;
  const s = state.stats;
  const diet = dietOf(state, rules);
  const filth = (state.poops >= 3 ? 1 : 0) + (s.hygiene < 20 ? 1 : 0);
  const hunger = s.satiety < 10 ? 1 : 0;
  const excess =
    (state.weight > rules.overweightThreshold ? 0.5 : 0) + (diet === 'unbalanced' ? 0.5 : 0);
  const factors = filth + hunger + excess;
  if (factors === 0) {
    state.sicknessPressure = Math.max(0, state.sicknessPressure - dtH);
    return;
  }
  state.sicknessPressure += factors * dtH;
  if (state.sicknessPressure >= rules.sicknessThresholdHours) {
    state.sickSince = t;
    // The biggest factor decides what it catches.
    state.illness = illnessFor(filth, hunger, excess);
    state.medicineDoses = 0;
    state.sicknessPressure = 0;
    state.sickReminded = false;
    events.push({ type: 'fell_ill', at: t, data: { illness: state.illness } });
  }
}

function illnessFor(filth: number, hunger: number, excess: number): Illness {
  if (filth >= hunger && filth >= excess && filth > 0) return 'infection';
  if (excess >= hunger && excess > 0) return 'indigestion';
  return 'weakness';
}

function health(
  state: PetState,
  t: number,
  dtH: number,
  rules: GameRules,
  events: PetEvent[],
): void {
  const s = state.stats;
  if (state.sickSince !== null)
    s.health -= rules.sickHealthLossPerHour * modOf(state, rules, 'sickHealthLoss') * dtH;
  if (s.satiety <= 0) s.health -= rules.starvingHealthLossPerHour * dtH;
  if (state.sickSince === null && s.satiety > 40 && s.happiness > 30) {
    const balanced = dietOf(state, rules) === 'balanced';
    s.health += rules.healthRegenPerHour * (balanced ? rules.balancedRegenFactor : 1) * dtH;
  }
  clampStats(s);

  if (s.health <= 0) {
    if (rules.departureEnabled) {
      state.status = 'gone';
      state.endedAt = t;
      state.asleep = false;
      events.push({ type: 'departed', at: t, data: { cause: 'health' } });
    } else {
      s.health = 1;
    }
  }
}

function careMistakes(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  const active: Record<Need, boolean> = {
    hunger: state.stats.satiety <= 0,
    sadness: state.stats.happiness <= 0,
    mess: state.poops >= rules.maxPoops,
    sickness: state.sickSince !== null,
  };
  const grace = gameHours(rules, rules.mistakeGraceHours);
  for (const need of Object.keys(active) as Need[]) {
    const tracker = state.needs[need];
    if (!active[need]) {
      state.needs[need] = null;
    } else if (!tracker) {
      state.needs[need] = { since: t, counted: false };
    } else if (!tracker.counted && t - tracker.since >= grace) {
      tracker.counted = true;
      state.careMistakes++;
      state.stageCareMistakes++;
      state.bond = clamp(state.bond - 5);
      events.push({ type: 'care_mistake', at: t, data: { need } });
    }
  }
}

/** Once per illness, when it lasts: the owner may have forgotten (see `sickReminderHours`). */
function sickReminder(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  if (state.sickSince === null || state.sickReminded || rules.sickReminderHours <= 0) return;
  if (t - state.sickSince < gameHours(rules, rules.sickReminderHours)) return;
  state.sickReminded = true;
  events.push({ type: 'sick_long', at: t, data: { illness: state.illness ?? null } });
}

/**
 * Another player cared for the pet: its neglect goes down by `neglectHelpHours`, within a daily
 * budget (`neglectHelpMaxPerDay`, per window of 24 game hours). Returns what was taken off.
 * Pure bookkeeping on `state`; a pet that is not neglected has nothing to relieve.
 */
export function relieveNeglect(state: PetState, at: number, rules: GameRules): number {
  const meter = state.neglect ?? 0;
  if (meter <= 0 || rules.neglectHelpHours <= 0) return 0;
  const day = gameHours(rules, 24);
  const window =
    state.neglectHelped && at - state.neglectHelped.since < day
      ? state.neglectHelped
      : { since: at, hours: 0 };
  const relief = Math.min(
    rules.neglectHelpHours,
    meter,
    Math.max(0, rules.neglectHelpMaxPerDay - window.hours),
  );
  if (relief <= 0) return 0;
  state.neglect = meter - relief;
  state.neglectHelped = { since: window.since, hours: window.hours + relief };
  return relief;
}

/**
 * The hidden neglect meter: every need left unattended past the grace period feeds it, care
 * drains it. Full, the pet gives up and leaves, whatever its health.
 */
function neglect(
  state: PetState,
  t: number,
  dtH: number,
  rules: GameRules,
  events: PetEvent[],
): void {
  if (rules.neglectLeaveHours <= 0) return;
  const ignored = Object.values(state.needs).filter((tracker) => tracker?.counted).length;
  const before = state.neglect ?? 0;
  state.neglect =
    ignored > 0 ? before + ignored * dtH : Math.max(0, before - rules.neglectRecoveryPerHour * dtH);
  if (state.neglect < rules.neglectLeaveHours || !rules.departureEnabled) return;
  state.status = 'gone';
  state.endedAt = t;
  state.asleep = false;
  events.push({ type: 'departed', at: t, data: { cause: 'neglect' } });
}

function tantrum(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  if (state.stage === 'baby' || state.stage === 'elder') return;
  if (state.tantrumSince !== null) {
    if (t - state.tantrumSince >= gameHours(rules, rules.tantrumWindowHours)) {
      // Nobody reacted: the pet learns it can get away with it.
      state.tantrumSince = null;
      state.stats.discipline = clamp(state.stats.discipline - rules.tantrumIgnoredDiscipline);
      state.nextTantrumAt = t + tantrumDelay(state, rules);
      events.push({ type: 'attention_ignored', at: t });
    }
    return;
  }
  if (t >= state.nextTantrumAt && !state.asleep && !isAway(state, t)) {
    state.tantrumSince = t;
    events.push({ type: 'attention_call', at: t });
  }
}

function aging(state: PetState, t: number, rules: GameRules, events: PetEvent[]): void {
  const base = rules.stageHours[state.stage];
  if (base === null) return;
  const hours = state.stage === 'baby' ? base : base * lifespanFactor(state, rules);
  if (t - state.stageStartedAt < gameHours(rules, hours)) return;
  const next = STAGES[STAGES.indexOf(state.stage) + 1] as Stage | undefined;
  if (!next) return;
  const from = state.stage;
  state.stage = next;
  state.stageStartedAt = t;
  // Elders keep the form they had as adults.
  if (next !== 'elder') state.form = pickForm(state, from);
  if (next === 'adult') consolidate(state, rules);
  state.stageCareMistakes = 0;
  events.push({ type: 'evolved', at: t, data: { from, to: next, form: state.form } });
}

/** Evolution branch, from the care received during the stage that just ended. */
export function pickForm(state: PetState, from: Stage): Form {
  const mistakes = state.stageCareMistakes;
  // Babies cannot be disciplined yet: only care and affection count.
  const disciplined = from === 'baby' || state.stats.discipline >= 50;
  const unruly = from !== 'baby' && state.stats.discipline < 25;
  const attached = state.bond >= (from === 'baby' ? 5 : 30);
  if (mistakes <= 1 && disciplined && attached) return 'radiant';
  if (mistakes >= 4 || unruly) return 'rascal';
  return 'gentle';
}

/** Below this energy, an awake pet left alone at night goes to bed (see `aloneBedtimeHours`). */
const ALONE_BEDTIME_ENERGY = 50;

/** The lightest a pet gets, whatever it does. */
export const MIN_WEIGHT = 5;

export function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function clampStats(stats: Stats): void {
  for (const key of Object.keys(stats) as (keyof Stats)[]) stats[key] = clamp(stats[key]);
}
