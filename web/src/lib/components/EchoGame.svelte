<script lang="ts">
  /**
   * The echo game: the companion lights up a sequence of colours, the player repeats it. Three
   * rounds, one colour longer each time; each round repeated without a mistake is a point.
   * The rules are in `minigames.ts`.
   */
  import { ECHO, echoProgress, echoSequence, type EchoColor } from '#lib/minigames.ts';
  import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';

  interface Props {
    onfinish: (score: number) => void;
    oncancel: () => void;
  }
  let { onfinish, oncancel }: Props = $props();

  const ICONS: Record<EchoColor, string> = { red: '🔴', blue: '🔵', green: '🟢', yellow: '🟡' };

  const LABELS: Record<EchoColor, MessageKey> = {
    red: 'minigame.color_red',
    blue: 'minigame.color_blue',
    green: 'minigame.color_green',
    yellow: 'minigame.color_yellow',
  };

  let round = $state(0);
  let score = $state(0);
  let sequence = $state.raw<EchoColor[]>(echoSequence(ECHO.firstLength));
  let answer = $state.raw<EchoColor[]>([]);
  /** The colour lit right now while the sequence is shown; `null` between two colours. */
  let lit = $state<EchoColor | null>(null);
  let showing = $state(true);
  let last = $state<'won' | 'lost' | null>(null);
  let over = $derived(round >= ECHO.rounds);

  // Shows the sequence of the round, one colour after the other, then hands over to the player.
  $effect(() => {
    if (over) return;
    const current = sequence;
    showing = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    current.forEach((color, i) => {
      timers.push(setTimeout(() => (lit = color), 700 + i * ECHO.showMs));
      timers.push(setTimeout(() => (lit = null), 700 + i * ECHO.showMs + ECHO.showMs * 0.7));
    });
    timers.push(setTimeout(() => (showing = false), 700 + current.length * ECHO.showMs));
    return () => timers.forEach(clearTimeout);
  });

  function press(color: EchoColor) {
    if (showing || over) return;
    answer = [...answer, color];
    const progress = echoProgress(sequence, answer);
    if (progress === 'right') return;
    const won = progress === 'complete';
    if (won) score++;
    last = won ? 'won' : 'lost';
    round++;
    answer = [];
    if (round < ECHO.rounds) sequence = echoSequence(ECHO.firstLength + round);
  }
</script>

{#if !over}
  <p>{t('minigame.round', { round: round + 1, total: ECHO.rounds, score })}</p>
  <p class="muted">{showing ? t('minigame.echo_watch') : t('minigame.echo_repeat')}</p>
  {#if last}<p class="result">{last === 'won' ? t('minigame.won') : t('minigame.lost')}</p>{/if}
  <div class="pads">
    {#each ECHO.colors as color (color)}
      <button
        class="pad"
        class:lit={lit === color}
        disabled={showing}
        aria-label={t(LABELS[color])}
        onclick={() => press(color)}
      >
        {ICONS[color]}
      </button>
    {/each}
  </div>
  <button class="link" onclick={oncancel}>{t('minigame.stop')}</button>
{:else}
  <p class="result">{t('minigame.final', { score, total: ECHO.rounds })}</p>
  <button class="primary" onclick={() => onfinish(score)}>{t('minigame.finish')}</button>
{/if}

<style>
  .pads {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.6rem;
    margin: 1rem 0;
  }
  .pad {
    font-size: 2rem;
    padding: 0.8rem 0;
    opacity: 0.55;
  }
  .pad.lit {
    opacity: 1;
    transform: scale(1.15);
  }
  .result {
    font-weight: bold;
  }
</style>
