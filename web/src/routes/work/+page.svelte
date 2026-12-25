<script lang="ts">
  import { applyAction, GameError, WORK } from '@2tamago/core';
  import type { WorkStatus } from '@2tamago/core/contracts';
  import { api } from '#lib/api.ts';
  import { game } from '#lib/game.svelte.ts';
  import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import { toasts } from '#lib/toasts.svelte.ts';
  import { question, WORK_GAMES, type WorkGameKind, type WorkQuestion } from '#lib/work-games.ts';

  let status = $state.raw<WorkStatus | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let now = $state(Date.now());

  /** Derived, so that the page only reloads when another companion is chosen. */
  let petId = $derived(game.snapshot?.id);

  function load() {
    api
      .work(petId)
      .then((s) => (status = s))
      .catch((e: Error) => (error = e.message));
  }
  $effect(load);
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  /** Time left before `at`, as "12 min 05 s"; null once it has passed. */
  function wait(at: number | undefined): string | null {
    const left = Math.ceil(((at ?? 0) - (now + game.clockOffset)) / 1000);
    if (left <= 0) return null;
    const minutes = Math.floor(left / 60);
    const seconds = String(left % 60).padStart(2, '0');
    return `${minutes} min ${seconds} s`;
  }
  let playerWait = $derived(wait(status?.playerAvailableAt));
  let petWait = $derived(wait(status?.petAvailableAt));

  /** Why the companion cannot work right now (the engine's refusal code), if it cannot. */
  let petBlocker = $derived.by(() => {
    const pet = game.pet;
    if (!pet || !game.rules) return null;
    try {
      applyAction(pet, { type: 'work' }, now + game.clockOffset, game.rules);
      return null;
    } catch (e) {
      if (e instanceof GameError) return e.code;
      throw e;
    }
  });

  // The skill game: a job at the market, drawn at random each time (see `work-games.ts`).
  const pickGame = (): WorkGameKind => WORK_GAMES[Math.floor(Math.random() * WORK_GAMES.length)]!;
  const first = pickGame();
  let kind = $state<WorkGameKind>(first);
  let current = $state.raw<WorkQuestion>(question(first));

  /** What the question says (the calculation, or the sentence for the others). */
  function prompt(q: WorkQuestion): string {
    if (q.kind === 'sum') return `${q.a} ${q.op === '+' ? '+' : '−'} ${q.b}`;
    if (q.kind === 'basket') return t('work.basket_prompt');
    return t('work.count_prompt', { target: q.target });
  }
  let playing = $state(false);
  let round = $state(0);
  let score = $state(0);

  function start() {
    playing = true;
    round = 0;
    score = 0;
    kind = pickGame();
    current = question(kind);
  }
  function choose(value: number) {
    if (value === current.answer) score++;
    round++;
    current = question(kind);
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    busy = true;
    try {
      await task();
    } catch (e) {
      toasts.push((e as Error).message, 'error');
    } finally {
      busy = false;
      load();
    }
  }

  const cashIn = () =>
    run(async () => {
      const result = await api.workPlayer(score);
      playing = false;
      if (game.player) game.player.coins = result.coins;
      toasts.push(t('work.player.done', { count: result.earned }));
    });

  const sendPet = () =>
    run(async () => {
      const result = await api.workPet(petId);
      if (game.player) game.player.coins = result.coins;
      game.store(result.pet);
      toasts.push(t('work.pet.done', { name: result.pet.state.name, count: result.earned }));
    });
</script>

<h1>{t('work.title')}</h1>
<p class="muted">{t('work.intro')}</p>
{#if error}<p class="error">{error}</p>{/if}

<section class="card">
  <h2>{t('work.player.title')}</h2>
  <p>
    {t('work.player.text', { rounds: WORK.rounds, coins: WORK.coinsPerPoint })}
  </p>
  {#if !playing}
    <button class="primary" disabled={busy || !status || playerWait !== null} onclick={start}>
      {t('work.player.start')}
    </button>
    <small class="muted">
      {playerWait ? t('work.wait', { time: playerWait }) : t('work.ready')}
    </small>
  {:else if round < WORK.rounds}
    <p>{t('work.question', { round: round + 1, total: WORK.rounds, score })}</p>
    <p class="sum">{prompt(current)}</p>
    {#if current.kind === 'basket'}
      <ul class="basket">
        {#each current.lines as line (line.item)}
          <li>
            <span class="items">{line.item.repeat(line.qty)}</span>
            <span>{t('work.basket_line', { qty: line.qty, price: line.price })}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if current.kind === 'count'}<p class="shelf">{current.shelf.join(' ')}</p>{/if}
    <div class="row">
      {#each current.choices as choice (choice)}
        <button class="big" onclick={() => choose(choice)}>{choice}</button>
      {/each}
    </div>
    <button class="link" onclick={() => (playing = false)}>{t('work.cancel')}</button>
  {:else}
    <p class="sum">{t('work.final', { score, total: WORK.rounds })}</p>
    <button class="primary" disabled={busy} onclick={cashIn}>{t('work.submit')}</button>
  {/if}
</section>

<section class="card">
  {#if game.snapshot}
    <h2>{t('work.pet.title', { name: game.snapshot.state.name })}</h2>
    {#if status}
      <p>{t('work.pet.text', { min: status.petWageRange.min, max: status.petWageRange.max })}</p>
    {/if}
    <button
      class="primary"
      disabled={busy || !status || petWait !== null || petBlocker !== null}
      onclick={sendPet}
    >
      {t('work.pet.start')}
    </button>
    <small class="muted">
      {#if petWait}
        {t('work.wait', { time: petWait })}
      {:else if petBlocker}
        {t(`error.${petBlocker}` as MessageKey)}
      {:else}
        {t('work.ready')}
      {/if}
    </small>
  {:else}
    <p class="muted">{t('work.pet.no_pet')}</p>
  {/if}
</section>

<style>
  section {
    margin: 1rem 0;
  }
  h2 {
    margin: 0 0 0.4rem;
  }
  .row {
    display: flex;
    gap: 1rem;
    justify-content: center;
    margin: 1rem 0;
  }
  .big {
    font-size: 1.2rem;
    padding: 0.8rem 1.4rem;
  }
  .shelf {
    font-size: 1.6rem;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .basket {
    list-style: none;
    padding: 0;
    margin: 0.5rem auto;
    max-width: 22rem;
  }
  .basket li {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    align-items: center;
    padding: 0.2rem 0;
  }
  .items {
    font-size: 1.6rem;
  }
  .sum {
    font-size: 1.6rem;
    font-weight: bold;
    text-align: center;
  }
</style>
