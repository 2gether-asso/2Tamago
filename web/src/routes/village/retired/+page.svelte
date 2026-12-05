<script lang="ts">
  import PetSprite from '#lib/components/PetSprite.svelte';
  import { api } from '#lib/api.ts';
  import { formLabel, stageLabel } from '#lib/texts.ts';
  import { intlTag, t } from '#lib/i18n/index.svelte.ts';

  const retired = api.retiredPets();
  let format = $derived(new Intl.DateTimeFormat(intlTag(), { dateStyle: 'medium' }));
</script>

<h1>{t('retired.title')}</h1>
<p class="muted">{t('retired.intro')}</p>
<p><a href="/village">{t('visit.back')}</a></p>

{#await retired}
  <p class="muted">{t('common.loading')}</p>
{:then pets}
  {#if pets.length === 0}
    <p class="card">{t('retired.empty')}</p>
  {:else}
    <div class="grid">
      {#each pets as pet (pet.petId)}
        <div class="card entry">
          <PetSprite
            species={pet.species}
            stage={pet.stage}
            form={pet.form}
            color={pet.color}
            traits={pet.traits}
            mood="happy"
            equipped={pet.equipped}
            size={100}
          />
          <strong>{pet.name}</strong>
          <small class="muted">
            {stageLabel(pet.stage)}{pet.form ? ` · ${formLabel(pet.form)}` : ''}
          </small>
          <small class="muted">
            {format.format(pet.bornAt)}{pet.endedAt ? ` → ${format.format(pet.endedAt)}` : ''}
          </small>
          <small>{t('retired.owner', { ownerName: pet.ownerName })}</small>
        </div>
      {/each}
    </div>
  {/if}
{:catch error}
  <p class="card">{error.message}</p>
{/await}

<style>
  .entry {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
</style>
