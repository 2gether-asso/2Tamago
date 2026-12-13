<script lang="ts">
  /**
   * The skill check of a training session: stop the marker inside the target. The rules are in
   * `skillcheck.ts`; this draws the bar and reads the tap (or Space/Enter). The result goes to the
   * `train` action as its `check`.
   */
  import type { TrickId } from '@2tamago/core';
  import {
    checkScore,
    markerAt,
    sweepMs,
    targetHalfWidth,
    type Intensity,
  } from '#lib/skillcheck.ts';
  import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import { trickLabel } from '#lib/texts.ts';

  interface Props {
    trick: TrickId;
    /** The current level of the trick (0 to 3): the higher, the harder. */
    level: 0 | 1 | 2 | 3;
    /** The effort chosen for the session: it sets the speed and the size of the target. */
    intensity: Intensity;
    ondone: (check: number) => void;
    oncancel: () => void;
  }
  let { trick, level, intensity, ondone, oncancel }: Props = $props();

  const RESULTS: MessageKey[] = [
    'skill.result_0',
    'skill.result_1',
    'skill.result_2',
    'skill.result_3',
  ];
  const half = $derived(targetHalfWidth(level, intensity));
  let position = $state(0);
  let result = $state<number | null>(null);

  $effect(() => {
    if (result !== null) return;
    const started = performance.now();
    let frame = 0;
    const sweep = sweepMs(level, intensity);
    function tick(now: number) {
      position = markerAt(now - started, sweep);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  /** The marker is stopped at the touch itself, not at the click that follows the release. */
  function stop() {
    if (result !== null) return;
    result = checkScore(position, half);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (result === null) stop();
      else ondone(result);
    } else if (event.key === 'Escape') oncancel();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="backdrop">
  <div class="card dialog">
    <h2>{t('skill.title', { trick: trickLabel(trick) })}</h2>
    <p class="muted">{t('skill.hint')}</p>
    <div class="bar" aria-hidden="true">
      <div class="target" style="left: {(0.5 - half) * 100}%; width: {half * 200}%"></div>
      <div class="marker" style="left: {position * 100}%"></div>
    </div>
    {#if result === null}
      <button
        class="primary big"
        onpointerdown={(event) => {
          event.preventDefault();
          stop();
        }}
        onclick={stop}
      >
        {t('skill.now')}
      </button>
      <button class="link" onclick={oncancel}>{t('minigame.stop')}</button>
    {:else}
      <p class="result" aria-live="polite">{t(RESULTS[result]!)}</p>
      <button class="primary" onclick={() => ondone(result!)}>{t('skill.continue')}</button>
    {/if}
  </div>
</div>

<style>
  .bar {
    position: relative;
    height: 2rem;
    margin: 1rem 0;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    overflow: hidden;
  }
  .target {
    position: absolute;
    top: 0;
    bottom: 0;
    background: rgb(var(--accent-rgb) / 0.35);
  }
  .marker {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0.5rem;
    margin-left: -0.25rem;
    background: var(--accent);
    border-radius: var(--radius-pill);
  }
  .big {
    font-size: 1.2rem;
    padding: 0.8rem 2rem;
  }
  .result {
    font-weight: bold;
  }
</style>
