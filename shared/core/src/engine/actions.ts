import { getItem, isAccessory, isClothing, isMedicine, isSnack, type ItemId } from './catalog.js';
import { bowlCapacityOf } from './upgrades.js';
import { recordMeal } from './diet.js';
import { drinkCaffeine } from './effects.js';
import { isDefiant, reconcileReady, tantrumDelay } from './maturity.js';
import { GameError } from './errors.js';
import { alignToGrid, gameHours, type GameRules } from './rules.js';
import { clamp, endVacation, MIN_WEIGHT, relieveNeglect, simulate } from './simulate.js';
import { isAway } from './outing.js';
import { isBedtime } from './night.js';
import { applyRetirement } from './retirement.js';
import { applyHeirloom, type Heirloom } from './heirloom.js';
import { gainXp, resolveWalkEvent, statOf, walkSeed } from './rpg.js';
import { gameDay, walkEnergyCost, weatherAt } from './weather.js';
import { WORK } from './work.js';
import { grantWish } from './wishes.js';
import {
  BIRTHDAY,
  birthdayToCelebrate,
  DAY_THEME_EFFECTS,
  dayThemeAt,
  presentReady,
} from './surprises.js';
import { ageInDays, TIRED_ENERGY } from './view.js';
import { hashSeed, modOf, rollTraits, traitsOf } from './traits.js';
import { DEFAULT_ZONE, WALK_ZONES, zoneOpenTo, type WalkZoneId } from './zones.js';
import {
  HAIRS,
  PATTERNS,
  type Hair,
  type Pattern,
  type PetEvent,
  type PetState,
  type Species,
  type TrickId,
  TRICKS,
} from './types.js';

export interface NewPetInput {
  name: string;
  species: Species;
  color: number;
  /** Randomness for the traits; defaults to a hash of the name and the creation time. */
  seed?: number;
  /** What the previous companion handed down, if it retired (see `heirloomOf`). */
  heirloom?: Heirloom | null;
  now: number;
}

/** A fresh egg. */
export function createPet(input: NewPetInput, rules: GameRules): PetState {
  const state = newEgg(input, rules);
  if (input.heirloom) applyHeirloom(state, input.heirloom, rules);
  return state;
}

function newEgg(input: NewPetInput, rules: GameRules): PetState {
  const t = alignToGrid(rules, input.now);
  return {
    v: 1,
    name: input.name,
    species: input.species,
    color: Math.round(clamp(input.color, 0, 359)),
    traits: rollTraits(input.seed ?? hashSeed(`${input.name}:${input.now}`)),
    status: 'alive',
    stage: 'egg',
    form: null,
    bornAt: input.now,
    stageStartedAt: t,
    endedAt: null,
    simulatedAt: t,
    stats: { satiety: 100, happiness: 100, energy: 100, hygiene: 100, health: 100, discipline: 0 },
    weight: 10,
    bond: 0,
    asleep: false,
    poops: 0,
    nextPoopAt: Number.MAX_SAFE_INTEGER,
    sickSince: null,
    medicineDoses: 0,
    sicknessPressure: 0,
    careMistakes: 0,
    stageCareMistakes: 0,
    needs: { hunger: null, sadness: null, mess: null, sickness: null },
    tantrumSince: null,
    nextTantrumAt: Number.MAX_SAFE_INTEGER,
    outing: null,
    tricks: Object.fromEntries(TRICKS.map((trick) => [trick, 0])) as Record<TrickId, number>,
    lastCaressAt: null,
    equipped: null,
  };
}

/** Actions the owner can do on their own pet. */
export type OwnerAction =
  /** Without an item: the free ration. With a meal: its satiety, its food group. */
  | { type: 'feed'; item?: ItemId }
  | { type: 'treat'; item: ItemId }
  /** Fills the bowl with free rations, which the pet eats by itself when it gets hungry. */
  | { type: 'fillBowl' }
  | { type: 'play'; score: number }
  | { type: 'clean' }
  /** Without an item: the free, weak care. With a medicine: its effect. */
  | { type: 'medicine'; item?: ItemId }
  /** The doctor cures any illness at once; the server bills it (see `consultationBill`). */
  | { type: 'consultation' }
  | { type: 'sleep' }
  | { type: 'wake' }
  | { type: 'lights'; on: boolean }
  | { type: 'praise' }
  /** Make peace with a defiant adult: time together that warms the bond (see `isDefiant`). */
  | { type: 'reconcile' }
  | { type: 'scold' }
  | { type: 'caress' }
  /** The owner is busy with the pet (a mini game opens): it will not doze off for a while. */
  | { type: 'engage' }
  /**
   * `check` (0 to 3) is how well the owner did the skill check of the session (see
   * `TRAIN_CHECK_GAIN`); absent means a plain, average session (2). `intensity` is the owner's
   * choice of effort (see `TRAIN_INTENSITIES`); absent means normal.
   */
  | { type: 'train'; trick: TrickId; check?: number; intensity?: TrainIntensity }
  /** A job: the server pays it (see `petWage`) and keeps the cooldown; not sent by clients. */
  | { type: 'work' }
  | { type: 'equip'; item: ItemId | null }
  /** Change the coat pattern and the hair (free, as often as the owner likes). */
  | { type: 'style'; pattern: Pattern; hair: Hair }
  /** Put on a piece of clothing, or take it off (`null`). */
  | { type: 'dress'; item: ItemId | null }
  | { type: 'retire' }
  | { type: 'startVacation' }
  /** A vacation with a retired companion of the owner (the server checks `host`). */
  | { type: 'startStay'; host: string; hostNeglected?: boolean }
  /** A paid week-end at the boarding house (the server takes `boardingPrice`). */
  | { type: 'startBoarding' }
  /**
   * Has a retired companion of the owner come to help (`host`: its pet id; the server checks it
   * and says its name and whether it retired neglected). One at a time.
   */
  | { type: 'inviteHelper'; host: string; hostName?: string; hostNeglected?: boolean }
  | { type: 'dismissHelper' }
  | { type: 'endVacation' }
  /** Throws its birthday party (the server adds the cake). */
  | { type: 'celebrate' }
  /** Takes the present it found (the server draws what it is). */
  | { type: 'takePresent' };

/**
 * What a caretaker may do while a pet is in daycare: the day-to-day care, not what only its owner
 * decides (training, walks, items, vacations, retiring). The API enforces the list.
 */
/**
 * Coins the owner pays for an action: a simple ration (alone or to fill the bowl, one per ration
 * added) costs `rationPrice`. Everything else is free here (items are taken from the bag).
 * The doctor's consultation is split with the common pot instead, see `consultationBill`.
 * `state` is the pet as it is when the action starts.
 */
export function actionCoinCost(
  state: Pick<PetState, 'bowl' | 'upgrades'>,
  action: OwnerAction,
  rules: Pick<GameRules, 'rationPrice' | 'bowlCapacity' | 'biggerBowlCapacity' | 'boardingPrice'>,
): number {
  if (action.type === 'startBoarding') return rules.boardingPrice;
  if (action.type === 'feed' && action.item === undefined) return rules.rationPrice;
  if (action.type === 'fillBowl') {
    return Math.max(0, bowlCapacityOf(state, rules) - (state.bowl ?? 0)) * rules.rationPrice;
  }
  return 0;
}

/** The daily wealth tax on a purse of `coins` (whole coins, 0 under the threshold). */
export function wealthTax(
  coins: number,
  rules: Pick<GameRules, 'wealthTaxThreshold' | 'wealthTaxRate'>,
): number {
  return Math.floor(Math.max(0, coins - rules.wealthTaxThreshold) * rules.wealthTaxRate);
}

/**
 * Who pays a consultation when the common pot holds `pot` coins: the pot refunds all it can of
 * the price, the player pays what is missing.
 */
export function consultationBill(
  pot: number,
  rules: Pick<GameRules, 'consultationPrice'>,
): { refund: number; due: number } {
  const refund = Math.min(rules.consultationPrice, Math.max(0, pot));
  return { refund, due: rules.consultationPrice - refund };
}

export const CARETAKER_ACTION_TYPES = [
  'feed',
  'fillBowl',
  'clean',
  'medicine',
  'sleep',
  'wake',
  'lights',
  'praise',
  'scold',
  'caress',
] as const satisfies readonly OwnerAction['type'][];
export type CaretakerActionType = (typeof CARETAKER_ACTION_TYPES)[number];

/** Actions triggered by the server: outings, and what other players do. */
export type SystemAction =
  | { type: 'startOuting'; zone?: WalkZoneId }
  /** `seed` picks the walk event (default: derived from the pet and the walk, see `walkSeed`). */
  | { type: 'endOuting'; seed?: number }
  | { type: 'visitorCaress' }
  | { type: 'visitorTreat'; item: ItemId }
  /** A visitor's medicine for a sick pet (see `visitorMedicineHealthMax`). */
  | { type: 'visitorMedicine'; item: ItemId };

const SYSTEM_TYPES: ReadonlySet<string> = new Set([
  'startOuting',
  'endOuting',
  'visitorCaress',
  'visitorTreat',
  'visitorMedicine',
]);

export type PetAction = OwnerAction | SystemAction;

export interface ActionResult {
  state: PetState;
  /** Events from the simulation up to `now`, then from the action itself. */
  events: PetEvent[];
}

/**
 * Brings the pet up to date, then applies the action at `now`.
 * Throws a `GameError` when the action is not possible.
 */
export function applyAction(
  input: PetState,
  action: PetAction,
  now: number,
  rules: GameRules,
): ActionResult {
  const { state, events } = simulate(input, now, rules);
  const at = now;
  const s = state.stats;
  const add = (key: keyof typeof s, amount: number) => (s[key] = clamp(s[key] + amount));
  const disciplineBefore = s.discipline;

  if (state.status !== 'alive') throw new GameError('pet_gone');
  if (state.stage === 'egg') throw new GameError('still_an_egg');
  // Paused: the only thing left to do is to bring it back.
  if (state.vacationSince != null && action.type !== 'endVacation') {
    throw new GameError('on_vacation');
  }

  const requireHome = () => {
    if (isAway(state, at)) throw new GameError('away');
  };
  const requireAwake = () => {
    requireHome();
    if (state.asleep) throw new GameError('asleep');
  };

  /** Set by an action that had no effect (a caress on cooldown): it grants no wish. */
  let idle = false;
  const theme = dayThemeAt(rules, at);

  switch (action.type) {
    case 'feed': {
      requireAwake();
      if (s.satiety >= rules.fullSatiety) throw new GameError('not_hungry');
      if (theme === 'picnic') add('happiness', DAY_THEME_EFFECTS.picnic.feedHappiness);
      if (action.item === undefined) {
        add('satiety', rules.freeMealSatiety);
        state.weight += 1;
        break;
      }
      const meal = getItem(action.item);
      if (meal?.kind !== 'meal') throw new GameError('unknown_item');
      add('satiety', meal.satiety);
      state.weight += meal.weight;
      recordMeal(state, meal.group, rules);
      break;
    }
    case 'fillBowl': {
      requireHome();
      const capacity = bowlCapacityOf(state, rules);
      if ((state.bowl ?? 0) >= capacity) throw new GameError('bowl_full');
      state.bowl = capacity;
      break;
    }
    case 'treat':
    case 'visitorTreat': {
      requireAwake();
      const item = getItem(action.item);
      if (!item || !isSnack(action.item) || item.kind !== 'snack')
        throw new GameError('unknown_item');
      // Stuffing a full pet with treats: it only gets fatter.
      if (s.satiety >= rules.fullSatiety) state.weight += rules.overfeedWeight;
      for (const [key, value] of Object.entries(item.effects)) add(key as keyof typeof s, value);
      state.weight += item.weight;
      recordMeal(state, item.group ?? 'sweet', rules);
      if (item.caffeine) drinkCaffeine(state, item.caffeine, at, rules);
      if (action.type === 'treat') state.bond = clamp(state.bond + 1);
      else relieveNeglect(state, at, rules);
      break;
    }
    case 'play': {
      requireAwake();
      if (s.energy < PLAY_MIN_ENERGY) throw new GameError('too_tired');
      const left = playChargesLeft(state, at, rules);
      if (left < 1) throw new GameError('tired_of_playing');
      // Settle the refill, then spend one game.
      state.playCharges = left - 1;
      state.playChargesAt = at;
      const score = clamp(Math.round(action.score), 0, 3);
      const festive = theme === 'festival' ? DAY_THEME_EFFECTS.festival.playHappinessFactor : 1;
      add('happiness', Math.round((10 + score * 5) * festive));
      add('energy', -10);
      add('satiety', -3);
      state.weight = Math.max(MIN_WEIGHT, state.weight - 1);
      state.bond = clamp(state.bond + 2);
      gainXp(state, 'agility', 2, at, events);
      break;
    }
    case 'clean': {
      requireHome();
      // One tap is a full bath: cleaning is a chore, so it should not take several.
      state.poops = 0;
      s.hygiene = 100;
      if (theme === 'bubbles') add('happiness', DAY_THEME_EFFECTS.bubbles.cleanHappiness);
      break;
    }
    case 'medicine':
    case 'visitorMedicine': {
      requireHome();
      if (state.sickSince === null) throw new GameError('not_sick');
      if (action.type === 'visitorMedicine') {
        if (state.stats.health > rules.visitorMedicineHealthMax) {
          throw new GameError('not_critical');
        }
        if (!isMedicine(action.item)) throw new GameError('unknown_item');
      }
      let dose = rules.freeMedicineDose;
      let cure = false;
      if (action.item !== undefined) {
        const medicine = getItem(action.item);
        if (medicine?.kind !== 'medicine') throw new GameError('unknown_item');
        if (medicine.cures === 'any') dose = 1;
        else if (medicine.cures === state.illness) cure = true;
        else dose = rules.wrongMedicineDose;
      }
      state.medicineDoses += dose;
      if (action.type === 'visitorMedicine') relieveNeglect(state, at, rules);
      add('happiness', action.item === undefined ? -5 : -2);
      if (cure || state.medicineDoses >= rules.medicineDoses) {
        const illness = state.illness ?? null;
        state.sickSince = null;
        state.illness = null;
        state.medicineDoses = 0;
        events.push({ type: 'cured', at, data: { illness } });
      }
      break;
    }
    case 'consultation': {
      requireHome();
      if (state.sickSince === null) throw new GameError('not_sick');
      const illness = state.illness ?? null;
      state.sickSince = null;
      state.illness = null;
      state.medicineDoses = 0;
      events.push({ type: 'cured', at, data: { illness } });
      break;
    }
    case 'sleep': {
      requireAwake();
      if (s.energy >= 90) throw new GameError('not_sleepy');
      state.asleep = true;
      events.push({ type: 'fell_asleep', at, data: { exhausted: false } });
      break;
    }
    case 'wake': {
      requireHome();
      if (!state.asleep) throw new GameError('awake');
      state.asleep = false;
      // Waking it up means the lights are on again, or it would go straight back to sleep.
      state.lightsOff = false;
      add('happiness', -10);
      events.push({ type: 'woke_up', at });
      break;
    }
    case 'lights': {
      requireHome();
      if (action.on) {
        state.lightsOff = false;
        // Someone is there: it does not switch the light off again right away.
        state.lastInteractionAt = at;
      } else {
        if (!isBedtime(rules, at, state.stage)) throw new GameError('not_night');
        state.lightsOff = true;
        // Tucking it in is asking it to sleep: nothing keeps it up.
        delete state.lastInteractionAt;
      }
      break;
    }
    case 'praise': {
      requireAwake();
      if (!praiseReady(state, at, rules)) throw new GameError('praise_cooldown');
      state.lastPraiseAt = at;
      add('happiness', 5);
      state.bond = clamp(state.bond + 1);
      // Rewarding a tantrum teaches the wrong lesson.
      if (state.tantrumSince !== null) add('discipline', -5);
      break;
    }
    case 'reconcile': {
      requireAwake();
      if (!isDefiant(state, rules)) throw new GameError('not_defiant');
      if (!reconcileReady(state, at, rules)) throw new GameError('reconcile_cooldown');
      state.lastReconcileAt = at;
      state.bond = clamp(state.bond + rules.reconcileBond);
      add('happiness', 10);
      // A pet that has just made up does not act out for a while.
      if (state.nextMischiefAt !== undefined) {
        state.nextMischiefAt = Math.max(
          state.nextMischiefAt,
          at + gameHours(rules, rules.mischiefIntervalHours),
        );
      }
      break;
    }
    case 'scold': {
      requireAwake();
      if (state.tantrumSince !== null) {
        add('discipline', 25);
        state.tantrumSince = null;
        state.nextTantrumAt = alignToGrid(rules, at) + tantrumDelay(state, rules);
      } else {
        // Scolding for nothing hurts.
        add('happiness', -10);
        state.bond = clamp(state.bond - 3);
      }
      break;
    }
    case 'caress': {
      requireHome();
      if (caressReady(state, at, rules)) {
        add('happiness', 3);
        state.lastCaressAt = at;
        // Hearts every time, but the bond and the charm grow from the first caresses of the day only.
        const day = gameDay(rules, at);
        const count = state.affection?.day === day ? state.affection.count : 0;
        if (count < rules.caressBondPerDay) {
          state.affection = { day, count: count + 1 };
          state.bond = clamp(state.bond + modOf(state, rules, 'caressBond'));
          gainXp(state, 'charm', rules.caressCharmXp, at, events);
        }
      } else {
        idle = true;
      }
      break;
    }
    case 'visitorCaress': {
      requireHome();
      add('happiness', 8);
      relieveNeglect(state, at, rules);
      break;
    }
    case 'train': {
      requireAwake();
      if (state.stage === 'baby') throw new GameError('too_young');
      if (s.energy < TIRED_ENERGY) throw new GameError('too_tired');
      if (s.satiety < 20) throw new GameError('too_hungry');
      const effort = Math.max(0, TRAIN_INTENSITIES.indexOf(action.intensity ?? 'normal'));
      add('energy', -rules.trainEnergy[effort]!);
      add('satiety', -3);
      // A botched check (0) leaves the pet distracted: little progress, and no lesson learned.
      const check = clamp(Math.round(action.check ?? DEFAULT_TRAIN_CHECK), 0, 3);
      const before = trickLevel(state.tricks[action.trick]);
      const focus = s.happiness >= 50 ? 1 : 0.5;
      const boost = theme === 'training' ? DAY_THEME_EFFECTS.training.trainFactor : 1;
      // A sharper pet (wit) learns a little faster.
      const sharp = 1 + (statOf(state, 'wit') - 1) * TRAIN_WIT_BONUS;
      // A defiant pet only half listens.
      const obedience = isDefiant(state, rules) ? rules.defiantTrainFactor : 1;
      const gain =
        8 *
        (1 + s.discipline / 100) *
        focus *
        boost *
        sharp *
        obedience *
        TRAIN_CHECK_GAIN[check]! *
        rules.trainGain[effort]!;
      state.tricks[action.trick] = clamp(state.tricks[action.trick] + gain);
      state.bond = clamp(state.bond + 1);
      if (check > 0) {
        add('discipline', rules.trainDiscipline);
        gainXp(state, 'wit', 3, at, events);
      }
      const after = trickLevel(state.tricks[action.trick]);
      if (after > before) {
        events.push({ type: 'trick_level_up', at, data: { trick: action.trick, level: after } });
      }
      break;
    }
    case 'work': {
      requireAwake();
      if (state.stage === 'baby') throw new GameError('too_young');
      if (s.energy < WORK.petMinEnergy) throw new GameError('too_tired');
      if (s.satiety < WORK.petMinSatiety) throw new GameError('too_hungry');
      add('energy', -WORK.petCost.energy);
      add('satiety', -WORK.petCost.satiety);
      add('happiness', -WORK.petCost.happiness);
      add('hygiene', -WORK.petCost.hygiene);
      break;
    }
    case 'equip': {
      if (action.item !== null && !isAccessory(action.item)) throw new GameError('unknown_item');
      state.equipped = action.item;
      break;
    }
    case 'style': {
      if (!PATTERNS.includes(action.pattern) || !HAIRS.includes(action.hair)) {
        throw new GameError('unknown_style');
      }
      state.traits = { ...traitsOf(state), pattern: action.pattern, hair: action.hair };
      break;
    }
    case 'dress': {
      if (action.item !== null && !isClothing(action.item)) throw new GameError('unknown_item');
      state.outfit = action.item;
      break;
    }
    case 'retire': {
      if (state.stage !== 'elder') throw new GameError('not_elder');
      state.status = 'retired';
      applyRetirement(state, rules);
      state.endedAt = at;
      events.push({ type: 'retired', at });
      break;
    }
    case 'startVacation':
    case 'startStay': {
      requireHome();
      const coolingDown =
        state.vacationEndedAt != null &&
        at - state.vacationEndedAt < gameHours(rules, rules.vacationCooldownHours);
      if (coolingDown) throw new GameError('vacation_cooldown');
      state.vacationSince = at;
      state.vacationHost = action.type === 'startStay' ? action.host : null;
      state.vacationHostNeglected = action.type === 'startStay' && !!action.hostNeglected;
      events.push({ type: 'vacation_started', at });
      break;
    }
    case 'inviteHelper': {
      requireHome();
      if (state.helper) throw new GameError('has_helper');
      state.helper = {
        id: action.host,
        name: action.hostName ?? '',
        ...(action.hostNeglected && { neglected: true }),
      };
      break;
    }
    case 'dismissHelper': {
      requireHome();
      if (!state.helper) throw new GameError('no_helper');
      delete state.helper;
      break;
    }
    case 'startBoarding': {
      requireHome();
      if (nextBoardingAt(state, at, rules) !== null) throw new GameError('boarding_cooldown');
      state.vacationSince = at;
      state.vacationBoarding = true;
      state.vacationHost = null;
      state.boardedAt = at;
      events.push({ type: 'vacation_started', at, data: { boarding: true } });
      break;
    }
    case 'endVacation': {
      if (state.vacationSince == null) throw new GameError('not_on_vacation');
      endVacation(state, at, rules, events, false);
      break;
    }
    case 'celebrate': {
      requireAwake();
      if (!birthdayToCelebrate(state, at, rules)) throw new GameError('not_birthday');
      const age = ageInDays(state, at, rules);
      state.celebratedAge = age;
      add('happiness', BIRTHDAY.happiness);
      state.bond = clamp(state.bond + BIRTHDAY.bond);
      events.push({ type: 'birthday', at, data: { age } });
      break;
    }
    case 'takePresent': {
      requireHome();
      if (!presentReady(state, at, rules)) throw new GameError('no_present');
      state.presentDay = gameDay(rules, at);
      events.push({ type: 'present', at });
      break;
    }
    case 'engage': {
      requireHome();
      break;
    }
    case 'startOuting': {
      // A walk waiting to be collected counts too: collect it first.
      if (state.outing) throw new GameError('away');
      requireAwake();
      if (state.stage === 'baby') throw new GameError('too_young');
      const zone = WALK_ZONES[action.zone ?? DEFAULT_ZONE];
      if (!zoneOpenTo(zone, state.stage)) throw new GameError('zone_locked');
      // The weather of the day costs more or less energy (see `weather.ts`).
      const cost = walkEnergyCost(zone, weatherAt(rules, at, zone.id));
      if (s.energy < cost + 5) throw new GameError('too_tired');
      // The energy is spent now, when it sets off: collecting the walk later is a player-side action
      // and must not drain the pet (it would undo a night of sleep and could hit an exhausted pet).
      add('energy', -cost);
      state.outing = {
        startedAt: at,
        endsAt: at + gameHours(rules, rules.outingHours * zone.durationFactor),
        zone: zone.id,
      };
      break;
    }
    case 'endOuting': {
      if (!state.outing) throw new GameError('not_away');
      if (at < state.outing.endsAt) throw new GameError('outing_not_finished');
      const zone = WALK_ZONES[state.outing.zone ?? DEFAULT_ZONE];
      const seed = action.seed ?? walkSeed(state);
      state.outing = null;
      add('happiness', 15);
      add('satiety', -zone.satietyCost);
      state.weight = Math.max(MIN_WEIGHT, state.weight - 2);
      state.bond = clamp(state.bond + zone.bondGain);
      gainXp(state, 'vigor', zone.vigorXp, at, events);
      resolveWalkEvent(state, zone.id, seed, at, events);
      break;
    }
    default: {
      const exhaustive: never = action;
      throw new Error(`Unknown action ${JSON.stringify(exhaustive)}`);
    }
  }

  if (!idle && !SYSTEM_TYPES.has(action.type) && action.type !== 'lights') {
    state.lastInteractionAt = at;
  }

  // The owner's own actions may make a wish come true (not a visitor's: it is the owner's bond).
  if (!idle && !action.type.startsWith('visitor')) {
    const item = 'item' in action && action.item !== null ? action.item : undefined;
    grantWish(state, { type: action.type, item }, at, rules, events);
  }

  if (s.discipline > disciplineBefore) state.disciplineRaisedAt = at;
  return { state, events };
}

/** When the next week-end at the boarding house can be bought (real ms); `null`: right now. */
export function nextBoardingAt(
  state: Pick<PetState, 'boardedAt'>,
  now: number,
  rules: GameRules,
): number | null {
  if (state.boardedAt === undefined) return null;
  const next = state.boardedAt + gameHours(rules, rules.boardingCooldownHours);
  return next > now ? next : null;
}

export function caressReady(state: PetState, now: number, rules: GameRules): boolean {
  return (
    state.lastCaressAt === null || now - state.lastCaressAt >= rules.caressCooldownSeconds * 1000
  );
}

/** Games the pet is still willing to play at `now` (the quota refills one by one over time). */
/** Health at or below which a sick pet is in danger: visitors can then give it medicine. */
export const CRITICAL_HEALTH = 30;

export function isCritical(state: PetState): boolean {
  return (
    state.status === 'alive' && state.sickSince !== null && state.stats.health <= CRITICAL_HEALTH
  );
}

/** Energy needed to start a game (the web app disables Play below it). */
export const PLAY_MIN_ENERGY = 10;

export function playChargesLeft(state: PetState, now: number, rules: GameRules): number {
  const max = rules.playMaxCharges;
  if (state.playCharges === undefined || state.playChargesAt === undefined) return max;
  const refill = rules.playRefillSeconds * 1000;
  const back = refill > 0 ? Math.floor(Math.max(0, now - state.playChargesAt) / refill) : max;
  return Math.min(max, state.playCharges + back);
}

/**
 * When the next game comes back (real ms), or null when the quota is full. Counted from the last
 * time a game was played, so waiting only works in whole steps.
 */
export function nextPlayChargeAt(state: PetState, now: number, rules: GameRules): number | null {
  if (playChargesLeft(state, now, rules) >= rules.playMaxCharges) return null;
  const refill = rules.playRefillSeconds * 1000;
  const at = state.playChargesAt ?? now;
  return at + (Math.floor(Math.max(0, now - at) / refill) + 1) * refill;
}

export function praiseReady(state: PetState, now: number, rules: GameRules): boolean {
  return (
    state.lastPraiseAt == null || now - state.lastPraiseAt >= rules.praiseCooldownSeconds * 1000
  );
}

/** 0 = unknown, 1 = learning, 2 = known, 3 = mastered. */
/** Progress multiplier of a training session by the result of its skill check (0 to 3). */
export const TRAIN_CHECK_GAIN = [0.25, 0.7, 1, 1.4] as const;
/** The efforts of a training session, from the gentlest (`rules.trainEnergy`, `rules.trainGain`). */
export const TRAIN_INTENSITIES = ['gentle', 'normal', 'intense'] as const;
export type TrainIntensity = (typeof TRAIN_INTENSITIES)[number];
/** The check of a session where none was reported (a plain session). */
export const DEFAULT_TRAIN_CHECK = 2;
/** Extra training progress per point of wit above the first. */
export const TRAIN_WIT_BONUS = 0.02;

export function trickLevel(progress: number): 0 | 1 | 2 | 3 {
  if (progress >= 100) return 3;
  if (progress >= 50) return 2;
  if (progress > 0) return 1;
  return 0;
}
