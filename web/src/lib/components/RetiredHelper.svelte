<script lang="ts">
  import { helperRelief, type PetState } from '@2tamago/core';
  import type { AlbumEntry } from '@2tamago/core/contracts';
  import { api } from '#lib/api.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import { game } from '#lib/game.svelte.ts';

  interface Props {
    pet: PetState;
    /** The pet is hatched and at home. */
    available: boolean;
  }
  let { pet, available }: Props = $props();

  let retired = $state.raw<AlbumEntry[]>([]);
  let host = $state('');

  $effect(() => {
    api
      .album()
      .then((entries) => (retired = entries.filter((entry) => entry.status === 'retired')))
      .catch(() => {});
  });

  // One old companion helps one pet at a time.
  let free = $derived(
    retired.filter((entry) => !game.companions.some((c) => c.state.helper?.id === entry.petId)),
  );
  let chosen = $derived(host || free[0]?.petId || '');
  let chosenName = $derived(free.find((entry) => entry.petId === chosen)?.name ?? '');
  /** What it takes off the decay at this age, in percent. */
  let percent = $derived.by(() => {
    if (!game.rules) return 0;
    const share = pet.helper?.neglected ? game.rules.retireNeglectFactor : 1;
    return Math.round(helperRelief(pet.stage, game.rules) * share * 100);
  });
</script>

{#if pet.helper}
  <section class="card">
    <h3>{t('home.helper.title')}</h3>
    <p>{t('home.helper.active', { name: pet.name, helper: pet.helper.name, percent })}</p>
    <button disabled={!available || game.busy} onclick={() => game.act({ type: 'dismissHelper' })}>
      {t('home.helper.dismiss', { helper: pet.helper.name })}
    </button>
  </section>
{:else if free.length > 0}
  <section class="card">
    <h3>{t('home.helper.title')}</h3>
    <p class="muted">{t('home.helper.intro', { name: pet.name, percent })}</p>
    <select bind:value={host} aria-label={t('home.stay.host')}>
      {#each free as entry (entry.petId)}
        <option value={entry.petId} selected={entry.petId === chosen}>{entry.name}</option>
      {/each}
    </select>
    <button
      disabled={!available || game.busy || !chosen}
      onclick={() => game.act({ type: 'inviteHelper', host: chosen })}
    >
      {t('home.helper.invite', { helper: chosenName })}
    </button>
  </section>
{/if}
