import {
  alertsOf,
  EMPTY_ROOM,
  isUpgrade,
  moodOf,
  simulate,
  type GameRules,
  type Heirloom,
  type PetEvent,
  type PetState,
  type Room,
  type WalkZoneId,
} from '@2tamago/core';
import type {
  ActionResponse,
  Inventory,
  OwnerActionBody,
  PetDto,
  PlayerDto,
} from '@2tamago/core/contracts';
import { api, ApiError } from './api.ts';
import { canAdopt, selectCompanion, shownCompanions } from './companions.ts';
import { eventText, noticeText } from './texts.ts';
import { toasts } from './toasts.svelte.ts';

const REFRESH_MS = 60_000;
const CHOICE_KEY = '2tamago.pet';

/** The companion chosen last time, on this device. */
function storedChoice(): string | null {
  try {
    return localStorage.getItem(CHOICE_KEY);
  } catch {
    return null;
  }
}

/**
 * Client-side game state. The API is the authority; between two calls the web
 * app runs the same simulation as the server (`@2tamago/core`) so stat bars
 * move smoothly without polling.
 */
class Game {
  player = $state<PlayerDto | null>(null);
  inventory = $state<Inventory>({});
  room = $state<Room>(EMPTY_ROOM);
  /** What the last retired companion hands down to the next egg. */
  heirloom = $state<Heirloom | null>(null);
  /** The retired companions the next egg can descend from, latest first. */
  heirlooms = $state<(Heirloom & { petId: string })[]>([]);
  rules = $state<GameRules | null>(null);
  /** The latest pet of each place, as last received from the API, first place first. */
  snapshots = $state.raw<PetDto[]>([]);
  /** How many living companions the player may have. */
  places = $state(1);
  /** The second place can be bought. */
  secondPlaceUnlocked = $state(false);
  selectedId = $state<string | null>(storedChoice());
  /** The home screen shows a new egg for a free place, beside the other companion. */
  adopting = $state(false);
  /** Server time minus local time. */
  clockOffset = $state(0);
  now = $state(Date.now());
  busy = $state(false);
  loaded = $state(false);

  /** Every companion as it is now, predicted locally from the last snapshots. */
  companions: { id: string; state: PetState }[] = $derived.by(() =>
    this.snapshots.map(({ id, state }) => ({
      id,
      state: this.rules ? simulate(state, this.now + this.clockOffset, this.rules).state : state,
    })),
  );
  /** The ones the switcher shows. */
  shown = $derived(shownCompanions(this.companions, this.places));
  #selected = $derived(selectCompanion(this.shown, this.selectedId));
  /** Last received data of the selected companion. */
  snapshot: PetDto | null = $derived(
    this.snapshots.find((dto) => dto.id === this.#selected?.id) ?? null,
  );
  /** The selected companion as it is now. */
  pet: PetState | null = $derived(this.#selected?.state ?? null);
  canAdopt = $derived(canAdopt(this.companions, this.places));
  /** What the companions need, all together. */
  alertCount = $derived(
    this.companions.reduce(
      (total, { state }) => total + (state.status === 'alive' ? alertsOf(state).length : 0),
      0,
    ),
  );
  mood = $derived(this.pet ? moodOf(this.pet) : null);
  alerts = $derived(this.pet ? alertsOf(this.pet) : []);

  #timers: ReturnType<typeof setInterval>[] = [];
  #lastHatchSync = 0;

  /** Loads everything; resolves to false when the player is not signed in. */
  async load(): Promise<boolean> {
    try {
      const [me, rules] = await Promise.all([api.me(), this.rules ?? api.rules()]);
      this.rules = rules;
      this.player = me.player;
      this.inventory = me.inventory;
      this.room = me.room;
      this.heirloom = me.heirloom;
      this.heirlooms = me.heirlooms;
      // An API not yet updated only sends the one pet.
      this.snapshots = me.pets ?? (me.pet ? [me.pet] : []);
      this.places = me.places ?? 1;
      this.secondPlaceUnlocked = me.secondPlaceUnlocked ?? false;
      this.clockOffset = me.serverTime - Date.now();
      this.loaded = true;
      this.#startTimers();
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return false;
      throw error;
    }
  }

  /** Saves the arrangement of the room (the API answers with what it kept). */
  async saveRoom(room: Room): Promise<void> {
    this.room = await api.setRoom(room);
  }

  async refresh(): Promise<void> {
    if (this.player) await this.load();
  }

  /** Chooses the companion the pages are about. */
  select(id: string): void {
    this.selectedId = id;
    this.adopting = false;
    try {
      localStorage.setItem(CHOICE_KEY, id);
    } catch {
      // Private browsing: the choice lasts as long as the page.
    }
  }

  /** Puts a newer version of one of the player's pets in place. */
  store(pet: PetDto): void {
    this.snapshots = this.snapshots.map((known) => (known.id === pet.id ? pet : known));
  }

  async act(action: OwnerActionBody): Promise<ActionResponse | null> {
    const result = await this.#run(() => api.act(action, this.snapshot?.id));
    if (result) {
      // What the action used up: a treat, a meal or a medicine (the free care has no item).
      if (action.type === 'treat') this.#addItem(action.item, -1);
      else if ((action.type === 'feed' || action.type === 'medicine') && action.item) {
        this.#addItem(action.item, -1);
      } else if (action.type === 'retire') {
        // A retirement leaves an egg for the next companion: only the server knows which.
        const me = await api.me();
        this.heirloom = me.heirloom;
        this.heirlooms = me.heirlooms;
      }
    }
    return result;
  }

  /** `heirloomFrom`: the retired companion the egg descends from (`null`: none, `undefined`: the latest). */
  async adopt(
    name: string,
    species: PetState['species'],
    color: number,
    heirloomFrom?: string | null,
  ): Promise<void> {
    await this.#run(async () => {
      const egg = await api.adopt({ name, species, color, heirloomFrom });
      this.heirloom = null; // it went to this egg, or it was declined
      this.select(egg.id);
      await this.load();
    });
  }

  async startWalk(zone: WalkZoneId) {
    return this.#run(() => api.startWalk(zone, this.snapshot?.id));
  }

  async returnFromWalk() {
    const result = await this.#run(() => api.returnFromWalk(this.snapshot?.id));
    for (const item of result?.found.items ?? []) this.#addItem(item, 1);
    return result;
  }

  /** After giving a treat to another player's pet. */
  useItem(item: keyof Inventory): void {
    this.#addItem(item, -1);
  }

  #addItem(item: keyof Inventory, delta: number): void {
    this.inventory = {
      ...this.inventory,
      [item]: Math.max(0, (this.inventory[item] ?? 0) + delta),
    };
  }

  async buy(item: keyof Inventory, quantity = 1) {
    await this.#run(async () => {
      const result = await api.buy({ item, quantity });
      if (this.player) this.player.coins = result.coins;
      this.inventory = result.inventory;
      toasts.push('Merci pour ton achat !');
    });
    // The companion uses an upgrade at once: fetch it again.
    if (isUpgrade(item)) await this.refresh();
  }

  /** Applies a response that carries a pet (owner actions, walks). */
  applyResponse(response: ActionResponse): void {
    if (this.player) this.player.coins = response.coins;
    if (response.pet.ownerId === this.player?.id) {
      this.store(response.pet);
      this.#announce(response.events, response.pet.state.name);
      // What it brought back from the boarding house (the server already gave it).
      for (const event of response.events) {
        if (event.type === 'boarding_find') this.#addItem(event.data?.item as keyof Inventory, 1);
      }
    }
    for (const notice of response.notices) toasts.push(noticeText(notice));
  }

  signOut(): void {
    for (const timer of this.#timers) clearInterval(timer);
    this.#timers = [];
    this.player = null;
    this.snapshots = [];
    this.adopting = false;
    this.loaded = false;
  }

  async #run<T>(task: () => Promise<T>): Promise<T | null> {
    this.busy = true;
    try {
      const result = await task();
      if (result && typeof result === 'object' && 'pet' in result && 'coins' in result) {
        this.applyResponse(result as unknown as ActionResponse);
      }
      return result;
    } catch (error) {
      toasts.push(error instanceof Error ? error.message : String(error), 'error');
      return null;
    } finally {
      this.busy = false;
    }
  }

  #announce(events: PetEvent[], name: string): void {
    for (const event of events) {
      const text = eventText(event, name);
      // The story of a walk is told in the walk's own dialog.
      if (text && !['woke_up', 'fell_asleep', 'walk_event'].includes(event.type)) toasts.push(text);
    }
  }

  /**
   * The API hides an egg's traits, so a pet that hatched in our local prediction has none yet:
   * ask the server for the real state (at most once every 5 s while they disagree).
   */
  #syncHatching(): void {
    const hatched = this.snapshots.some(
      (dto, index) => dto.state.stage === 'egg' && this.companions[index]!.state.stage !== 'egg',
    );
    if (!hatched) return;
    if (this.now - this.#lastHatchSync < 5000) return;
    this.#lastHatchSync = this.now;
    void this.refresh().catch(() => {});
  }

  #startTimers(): void {
    if (this.#timers.length > 0) return;
    this.#timers.push(
      setInterval(() => {
        this.now = Date.now();
        this.#syncHatching();
      }, 1000),
    );
    this.#timers.push(setInterval(() => void this.refresh().catch(() => {}), REFRESH_MS));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.refresh().catch(() => {});
    });
  }
}

export const game = new Game();
