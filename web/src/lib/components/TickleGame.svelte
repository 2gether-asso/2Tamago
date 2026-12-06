<script lang="ts">
  /**
   * The tickle game: tap the companion as fast as possible for a few seconds. The rules are in
   * `minigames.ts`. The score (0-3) goes to the API like the other games'.
   */
  import { TICKLE, tickleScore } from '#lib/minigames.ts';
  import { t } from '#lib/i18n/index.svelte.ts';

  interface Props {
    onfinish: (score: number) => void;
    oncancel: () => void;
  }
  let { onfinish, oncancel }: Props = $props();

  let taps = $state(0);
  /** When the first tap happened: the clock starts there, not when the dialog opens. */
  let startedAt = $state<number | null>(null);
  let now = $state(0);
  let over = $derived(startedAt !== null && now - startedAt >= TICKLE.durationMs);
  let score = $derived(tickleScore(taps));
  let secondsLeft = $derived(
    startedAt === null
      ? TICKLE.durationMs / 1000
      : Math.max(0, Math.ceil((TICKLE.durationMs - (now - startedAt)) / 1000)),
  );

  $effect(() => {
    if (startedAt === null || over) return;
    const timer = setInterval(() => (now = performance.now()), 100);
    return () => clearInterval(timer);
  });

  function tap() {
    if (over) return;
    now = performance.now();
    startedAt ??= now;
    taps++;
  }
</script>

<p class="hint">{t('minigame.tickle_hint')}</p>
<p class="status">{t('minigame.tickle_status', { seconds: secondsLeft, taps })}</p>
{#if !over}
  <button class="tickle" onclick={tap} aria-label={t('minigame.tickle_button')}>🪶</button>
  <button class="link" onclick={oncancel}>{t('minigame.stop')}</button>
{:else}
  <p class="result">{t('minigame.final', { score, total: 3 })}</p>
  <button class="primary" onclick={() => onfinish(score)}>{t('minigame.finish')}</button>
{/if}

<style>
  .tickle {
    display: block;
    margin: 1rem auto;
    font-size: 3.5rem;
    padding: 1rem 2rem;
    touch-action: manipulation;
  }
  .result {
    font-weight: bold;
  }
</style>
