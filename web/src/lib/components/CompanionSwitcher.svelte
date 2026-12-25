<script lang="ts">
  import { alertsOf, moodOf } from '@2tamago/core';
  import { hasUnusedPlace } from '#lib/companions.ts';
  import { game } from '#lib/game.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import PetSprite from './PetSprite.svelte';

  interface Props {
    /** On the home screen, a new egg can be asked for. */
    home: boolean;
  }
  let { home }: Props = $props();

  let newEgg = $derived(
    home && game.canAdopt && hasUnusedPlace(game.companions, game.places) && !!game.pet,
  );
</script>

{#if game.shown.length + (newEgg ? 1 : 0) > 1}
  <div class="switcher" role="group" aria-label={t('home.companions.label')}>
    {#each game.shown as { id, state } (id)}
      {@const current = !game.adopting && game.snapshot?.id === id}
      {@const needs = state.status === 'alive' ? alertsOf(state).length : 0}
      <button class:selected={current} aria-pressed={current} onclick={() => game.select(id)}>
        <PetSprite
          species={state.species}
          stage={state.stage}
          form={state.form}
          color={state.color}
          traits={state.traits}
          mood={moodOf(state)}
          equipped={state.equipped}
          outfit={state.outfit}
          size={44}
        />
        <span class="name">{state.name}</span>
        {#if needs > 0}
          <span class="badge" aria-label={t('home.companions.needs', { count: needs })}>
            {needs}
          </span>
        {/if}
      </button>
    {/each}
    {#if newEgg}
      <button
        class:selected={game.adopting}
        aria-pressed={game.adopting}
        onclick={() => (game.adopting = true)}
      >
        + {t('home.companions.new_egg')}
      </button>
    {/if}
  </div>
{/if}

<style>
  .switcher {
    display: flex;
    gap: 0.6rem;
    justify-content: center;
    margin-bottom: 1rem;
  }
  button {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
    padding: 0.3rem 0.8rem;
  }
  button.selected {
    border: 2px solid var(--accent);
    background: var(--surface-2);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    min-width: 1.4rem;
    border-radius: 999px;
    background: var(--bad);
    color: white;
    font-size: 0.8rem;
  }
</style>
