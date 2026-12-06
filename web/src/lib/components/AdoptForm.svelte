<script lang="ts">
  import {
    HEIRLOOM,
    SPECIES,
    SPECIES_LABELS,
    XP_PER_POINT,
    type HeirloomBonus,
    type Species,
  } from '@2tamago/core';
  import { game } from '../game.svelte.ts';
  import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import PetSprite from './PetSprite.svelte';

  let name = $state('');
  let species = $state<Species>('mochi');
  let color = $state(Math.floor(Math.random() * 360));
  /** The retiree the egg descends from: the latest by default, `null` for none. */
  let descends = $state<string | null | undefined>(undefined);
  let chosen = $derived(descends === undefined ? (game.heirlooms[0]?.petId ?? null) : descends);

  const NAMES = [
    'Pompon',
    'Mochi',
    'Biscuit',
    'Nougat',
    'Truffe',
    'Praline',
    'Cacahuète',
    'Chouchou',
    'Pixel',
    'Bubulle',
    'Cookie',
    'Wasabi',
    'Miette',
    'Tofu',
    'Pistache',
    'Caramel',
    'Noisette',
    'Gaufre',
    'Sushi',
    'Boba',
    'Kiwi',
    'Mochi-Chan',
    'Flocon',
    'Perle',
  ];

  const pick = <T,>(items: readonly T[], except?: T): T => {
    const pool = items.length > 1 ? items.filter((item) => item !== except) : items;
    return pool[Math.floor(Math.random() * pool.length)]!;
  };
  const randomizeName = () => (name = pick(NAMES, name.trim()));
  const randomizeSpecies = () => (species = pick(SPECIES, species));
  const randomizeColor = () => (color = Math.floor(Math.random() * 360));
  /** Shuffles every field; nothing is submitted, so the player can still tweak the result. */
  function randomizeAll() {
    randomizeName();
    randomizeSpecies();
    randomizeColor();
  }

  /** What each bonus is worth, in the words of the player (a point of luck is `XP_PER_POINT`). */
  const BONUS: Record<HeirloomBonus, { key: MessageKey; count: number }> = {
    bond: { key: 'adopt.heirloom_bond', count: HEIRLOOM.bond },
    tricks: { key: 'adopt.heirloom_tricks', count: HEIRLOOM.trickProgress },
    luck: { key: 'adopt.heirloom_luck', count: HEIRLOOM.luckXp / XP_PER_POINT },
  };

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    await game.adopt(name.trim(), species, color, game.heirlooms.length > 0 ? chosen : undefined);
  }
</script>

<form class="card adopt" onsubmit={submit}>
  <h2>{t('adopt.title')}</h2>
  {#if game.heirlooms.length > 0}
    <fieldset class="heirloom">
      <legend>{t('adopt.heirloom_choose')}</legend>
      {#each game.heirlooms as option (option.petId)}
        {@const bonus = BONUS[option.bonus]}
        <label>
          <input
            type="radio"
            name="heirloom"
            checked={chosen === option.petId}
            onchange={() => (descends = option.petId)}
          />
          <span>
            <strong>{t('adopt.heirloom', { name: option.from })}</strong>
            {t(bonus.key, { count: bonus.count })}
          </span>
        </label>
      {/each}
      <label>
        <input
          type="radio"
          name="heirloom"
          checked={chosen === null}
          onchange={() => (descends = null)}
        />
        <span>{t('adopt.heirloom_none')}</span>
      </label>
    </fieldset>
  {/if}
  <button type="button" class="shuffle-all" onclick={randomizeAll}>
    🎲 {t('adopt.randomize_all')}
  </button>
  <p class="hint">{t('adopt.randomize_hint')}</p>
  <div class="row">
    <span>{t('adopt.species')}</span>
    <button
      type="button"
      class="dice"
      onclick={randomizeSpecies}
      title={t('adopt.randomize_species')}
      aria-label={t('adopt.randomize_species')}
    >
      🎲
    </button>
  </div>
  <div class="species">
    {#each SPECIES as option (option)}
      <button
        type="button"
        class:selected={species === option}
        onclick={() => (species = option)}
        aria-pressed={species === option}
      >
        <PetSprite species={option} stage="child" form={null} {color} mood="happy" size={110} />
        {SPECIES_LABELS[option]}
      </button>
    {/each}
  </div>
  <div class="row">
    <label>
      {t('adopt.color')}
      <input
        type="range"
        min="0"
        max="359"
        bind:value={color}
        style:accent-color="hsl({color} 70% 60%)"
      />
    </label>
    <button
      type="button"
      class="dice"
      onclick={randomizeColor}
      title={t('adopt.randomize_color')}
      aria-label={t('adopt.randomize_color')}
    >
      🎲
    </button>
  </div>
  <div class="row">
    <label>
      {t('adopt.name')}
      <input
        bind:value={name}
        maxlength="20"
        required
        placeholder="Pompon"
        title={t('adopt.name_hint')}
      />
    </label>
    <button
      type="button"
      class="dice"
      onclick={randomizeName}
      title={t('adopt.randomize_name')}
      aria-label={t('adopt.randomize_name')}
    >
      🎲
    </button>
  </div>
  <button class="primary" disabled={game.busy || !name.trim()}>{t('adopt.submit')}</button>
</form>

<style>
  .heirloom {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    border: 0;
    margin: 0 0 0.8rem;
    padding: 0.6rem 0.9rem;
    border-radius: var(--radius-md);
    background: rgb(var(--accent-rgb) / 0.1);
  }
  .adopt {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    align-items: center;
  }
  .species {
    display: flex;
    gap: 0.6rem;
    flex-wrap: wrap;
    justify-content: center;
  }
  .species button {
    display: flex;
    flex-direction: column;
    align-items: center;
    border-radius: var(--radius);
    padding: 0.4rem 0.8rem 0.8rem;
  }
  .species button.selected {
    border: 2px solid var(--accent);
    background: var(--surface-2);
  }
  .row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .hint {
    margin: 0;
    font-size: 0.85rem;
    opacity: 0.7;
    text-align: center;
  }
  .dice {
    padding: 0.2rem 0.5rem;
  }
  label {
    display: flex;
    gap: 0.8rem;
    align-items: center;
  }
</style>
