<script lang="ts">
  import { TRICKS, type PetState } from '@2tamago/core';
  import StatBar from '#lib/components/StatBar.svelte';
  import { t } from '#lib/i18n/index.svelte.ts';

  interface Props {
    pet: PetState;
  }
  let { pet }: Props = $props();

  let shown = $state(false);
  let temperament = $derived(pet.traits?.temperament);
  let longevity = $derived(pet.traits?.longevity);
</script>

<!-- Admins only: the server gives the hidden metrics of other companions to admins alone. -->
<section class="card">
  <label class="toggle">
    <input type="checkbox" bind:checked={shown} />
    {t('admin.inspect.toggle')}
  </label>
  {#if shown}
    <h2>{t('admin.inspect.title')}</h2>
    <p class="muted">{t('admin.inspect.hint')}</p>
    <div class="bars">
      <StatBar icon="😊" label={t('stat.happiness')} value={pet.stats.happiness} />
      <StatBar icon="🍙" label={t('stat.satiety')} value={pet.stats.satiety} />
      <StatBar icon="⚡" label={t('stat.energy')} value={pet.stats.energy} />
      <StatBar icon="🛁" label={t('stat.hygiene')} value={pet.stats.hygiene} />
      <StatBar icon="❤️" label={t('stat.health')} value={pet.stats.health} />
      <StatBar icon="🎓" label={t('stat.discipline')} value={pet.stats.discipline} />
      <StatBar icon="💞" label={t('stat.bond')} value={pet.bond} />
    </div>
    <dl>
      <dt>{t('admin.inspect.temperament')}</dt>
      <dd>{temperament ? t(`temperament.${temperament}`) : '–'}</dd>
      <dt>{t('admin.inspect.longevity')}</dt>
      <dd>{longevity === undefined ? '–' : longevity.toFixed(2)}</dd>
      <dt>{t('admin.inspect.form')}</dt>
      <dd>{pet.form ?? '–'}</dd>
      <dt>{t('admin.inspect.weight')}</dt>
      <dd>{Math.round(pet.weight)}</dd>
      <dt>{t('admin.inspect.care_mistakes')}</dt>
      <dd>{pet.careMistakes} / {pet.stageCareMistakes}</dd>
      <dt>{t('admin.inspect.sickness_pressure')}</dt>
      <dd>{pet.sicknessPressure.toFixed(1)}</dd>
      <dt>{t('admin.inspect.tricks')}</dt>
      <dd>
        {TRICKS.map((trick) => `${t(`trick.${trick}`)} ${Math.round(pet.tricks[trick] ?? 0)}`).join(
          ' · ',
        )}
      </dd>
    </dl>
  {/if}
</section>

<style>
  .bars {
    display: grid;
    gap: 0.5rem;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.25rem 1rem;
    margin: 1rem 0 0;
  }
  dt {
    color: var(--muted, inherit);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
</style>
