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
import { eventText, noticeText } from './texts.ts';
import { toasts } from './toasts.svelte.ts';

const REFRESH_MS = 60_000;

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
  /** Last pet received from the API. */
  snapshot = $state.raw<PetDto | null>(null);
  /** Server time minus local time. */
  clockOffset = $state(0);
  now = $state(Date.now());
  busy = $state(false);
  loaded = $state(false);

  /** The pet as it is now, predicted locally from the last snapshot. */
  pet: PetState | null = $derived.by(() => {
    if (!this.snapshot) return null;
    if (!this.rules) return this.snapshot.state;
    return simulate(this.snapshot.state, this.now + this.clockOffset, this.rules).state;
  });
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
      this.snapshot = me.pet;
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

  async act(action: OwnerActionBody): Promise<ActionResponse | null> {
    const result = await this.#run(() => api.act(action));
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
      this.snapshot = await api.adopt({ name, species, color, heirloomFrom });
      this.heirloom = null; // it went to this egg, or it was declined
      this.heirlooms = (await api.me()).heirlooms;
    });
  }

  async startWalk(zone: WalkZoneId) {
    return this.#run(() => api.startWalk(zone));
  }

  async returnFromWalk() {
    const result = await this.#run(() => api.returnFromWalk());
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
      this.snapshot = response.pet;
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
    this.snapshot = null;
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
    if (this.snapshot?.state.stage !== 'egg' || !this.pet || this.pet.stage === 'egg') return;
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
