<script lang="ts">
  import type { AlbumEntry } from '@2tamago/core/contracts';
  import { api } from '#lib/api.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import { game } from '#lib/game.svelte.ts';

  interface Props {
    petName: string;
    hours: number;
    /** Shortest stay that does the pet good. */
    minHours: number;
    /** The pet can leave (hatched, at home, not on cooldown). */
    available: boolean;
  }
  let { petName, hours, minHours, available }: Props = $props();

  let retired = $state.raw<AlbumEntry[]>([]);
  let host = $state('');

  $effect(() => {
    api
      .album()
      .then((entries) => (retired = entries.filter((entry) => entry.status === 'retired')))
      .catch(() => {});
  });

  let chosen = $derived(host || retired[0]?.petId || '');
  let chosenName = $derived(retired.find((entry) => entry.petId === chosen)?.name ?? '');
</script>

{#if retired.length > 0}
  <p class="muted">{t('home.stay.intro', { name: petName, hours, minHours })}</p>
  <select bind:value={host} aria-label={t('home.stay.host')}>
    {#each retired as entry (entry.petId)}
      <option value={entry.petId} selected={entry.petId === chosen}>{entry.name}</option>
    {/each}
  </select>
  <button
    disabled={!available || game.busy || !chosen}
    onclick={() =>
      confirm(t('home.stay.confirm', { name: petName, host: chosenName })) &&
      game.act({ type: 'startStay', host: chosen })}
  >
    {t('home.stay.start', { host: chosenName })}
  </button>
{/if}
