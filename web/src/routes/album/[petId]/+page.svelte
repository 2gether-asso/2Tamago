<script lang="ts">
  import type { AlbumEntry } from '@2tamago/core/contracts';
  import PetSprite from '#lib/components/PetSprite.svelte';
  import { api } from '#lib/api.ts';
  import { formLabel, stageLabel } from '#lib/texts.ts';
  import { toasts } from '#lib/toasts.svelte.ts';
  import { intlTag, t } from '#lib/i18n/index.svelte.ts';
  import type { PageProps } from './$types';

  let { params }: PageProps = $props();
  let pet = $state.raw<AlbumEntry | null>(null);
  let error = $state<string | null>(null);

  async function load() {
    try {
      const entries = await api.album();
      pet = entries.find((entry) => entry.petId === params.petId) ?? null;
      error = pet?.status === 'retired' ? null : t('album.not_retired');
    } catch (e) {
      error = (e as Error).message;
    }
  }
  $effect(() => {
    void params.petId;
    void load();
  });

  async function cuddle() {
    try {
      await api.cuddle(params.petId);
      await load();
    } catch (e) {
      toasts.push((e as Error).message, 'error');
    }
  }
  let format = $derived(new Intl.DateTimeFormat(intlTag(), { dateStyle: 'medium' }));
</script>

<p><a href="/album">{t('album.back')}</a></p>

{#if error}
  <p class="card">{error}</p>
{:else if pet}
  <div class="card entry">
    <h1>{pet.name}</h1>
    <PetSprite
      species={pet.species}
      stage={pet.stage}
      form={pet.form}
      color={pet.color}
      traits={pet.traits}
      mood="happy"
      size={200}
    />
    <p class="muted">{t('album.retired_intro')}</p>
    <small class="muted">
      {stageLabel(pet.stage)}{pet.form ? ` · ${formLabel(pet.form)}` : ''}
    </small>
    <small class="muted">
      {format.format(pet.bornAt)}{pet.endedAt ? ` → ${format.format(pet.endedAt)}` : ''}
    </small>
    {#if pet.cuddles > 0}<small>{t('album.cuddles', { count: pet.cuddles })}</small>{/if}
    <button disabled={pet.cuddleToday} onclick={cuddle}>
      {pet.cuddleToday ? t('album.cuddle_done') : t('album.cuddle')}
    </button>
  </div>
{/if}

<style>
  .entry {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
</style>
