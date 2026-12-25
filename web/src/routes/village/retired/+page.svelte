<script lang="ts">
  import type { RetiredTale } from '@2tamago/core';
  import type { RetiredPet } from '@2tamago/core/contracts';
  import PetSprite from '#lib/components/PetSprite.svelte';
  import SheetStats from '#lib/components/SheetStats.svelte';
  import TrickList from '#lib/components/TrickList.svelte';
  import { api } from '#lib/api.ts';
  import { game } from '#lib/game.svelte.ts';
  import { formLabel, stageLabel, taleText } from '#lib/texts.ts';
  import { toasts } from '#lib/toasts.svelte.ts';
  import { intlTag, t } from '#lib/i18n/index.svelte.ts';

  let query = $state('');
  let pets = $state.raw<RetiredPet[] | null>(null);
  let error = $state<string | null>(null);
  let format = $derived(new Intl.DateTimeFormat(intlTag(), { dateStyle: 'medium' }));
  let mine = $derived((pets ?? []).filter((pet) => pet.mine));
  let others = $derived((pets ?? []).filter((pet) => !pet.mine));
  let searching = $derived(query.trim() !== '');
  /** The story each resident just told, by pet id. */
  let tales = $state.raw<Record<string, RetiredTale>>({});
  let chatting = $state<string | null>(null);

  async function chat(pet: RetiredPet) {
    if (chatting) return;
    chatting = pet.petId;
    try {
      const result = await api.chat(pet.petId);
      tales = { ...tales, [pet.petId]: result.tale };
      pets = (pets ?? []).map((p) => (p.petId === pet.petId ? { ...p, chattedToday: true } : p));
      if (game.player) game.player.coins = result.coins;
    } catch (e) {
      toasts.push((e as Error).message, 'error');
    } finally {
      chatting = null;
    }
  }

  // Searching is done by the API: the list is capped, a search must reach every resident.
  $effect(() => {
    const q = query.trim();
    let stale = false;
    const timer = setTimeout(
      () => {
        api
          .retiredPets(q)
          .then((list) => {
            if (stale) return;
            pets = list;
            error = null;
          })
          .catch((e: Error) => {
            if (!stale) error = e.message;
          });
      },
      q ? 250 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  });
</script>

{#snippet resident(pet: RetiredPet)}
  <div class="card entry" class:mine={pet.mine}>
    <PetSprite
      species={pet.species}
      stage={pet.stage}
      form={pet.form}
      color={pet.color}
      traits={pet.traits}
      mood="happy"
      equipped={pet.equipped}
      outfit={pet.outfit}
      size={100}
    />
    <strong>{pet.name}</strong>
    <small class="muted">
      {stageLabel(pet.stage)}{pet.form ? ` · ${formLabel(pet.form)}` : ''}
    </small>
    <small class="muted">
      {format.format(pet.bornAt)}{pet.endedAt ? ` → ${format.format(pet.endedAt)}` : ''}
    </small>
    {#if pet.mine}
      <a class="link-button" href="/album/{pet.petId}">{t('album.open')}</a>
    {:else}
      <small>
        <a
          href="/players/{pet.ownerId}"
          title={t('retired.owner_link', { ownerName: pet.ownerName })}
        >
          {t('retired.owner', { ownerName: pet.ownerName })}
        </a>
      </small>
      <button disabled={pet.chattedToday || chatting !== null} onclick={() => chat(pet)}>
        {pet.chattedToday ? t('retired.chatted') : t('retired.chat')}
      </button>
    {/if}
    <details>
      <summary>{t('retired.sheet')}</summary>
      <h3>{t('rpg.stats')} · {t('rpg.level', { level: pet.sheet.level })}</h3>
      <SheetStats sheet={pet.sheet} showProgress={false} />
      <h3>{t('profile.tricks')}</h3>
      <TrickList tricks={pet.tricks} />
    </details>
    {#if tales[pet.petId]}
      <blockquote class="tale">
        <strong>{t('retired.tale_title', { name: pet.name })}</strong>
        <p>{taleText(tales[pet.petId]!)}</p>
      </blockquote>
    {/if}
  </div>
{/snippet}

<h1>{t('retired.title')}</h1>
<p class="muted">{t('retired.intro')}</p>

<input
  type="search"
  bind:value={query}
  placeholder={t('retired.search')}
  aria-label={t('retired.search')}
/>

{#if error}
  <p class="card">{error}</p>
{:else if pets === null}
  <p class="muted">{t('common.loading')}</p>
{:else if pets.length === 0}
  <p class="card">{searching ? t('retired.no_match') : t('retired.empty')}</p>
{:else}
  <h2>{t('retired.mine')}</h2>
  {#if mine.length === 0}
    {#if !searching}<p class="muted">{t('retired.mine_empty')}</p>{/if}
  {:else}
    <div class="grid">
      {#each mine as pet (pet.petId)}{@render resident(pet)}{/each}
    </div>
  {/if}

  {#if others.length > 0}
    <h2>{t('retired.others')}</h2>
    <div class="grid">
      {#each others as pet (pet.petId)}{@render resident(pet)}{/each}
    </div>
  {/if}
{/if}

<style>
  .entry {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  /* The statistics do not fit in a grid column: an open sheet takes the whole row. */
  .entry:has(details[open]) {
    grid-column: 1 / -1;
  }
  details {
    margin-top: 0.6rem;
  }
  details[open] {
    width: 100%;
    max-width: 22rem;
  }
  summary {
    cursor: pointer;
  }
  .tale {
    margin: 0.6rem 0 0;
    font-size: 0.9rem;
  }
  .tale p {
    margin: 0.2rem 0 0;
    font-style: italic;
  }
  .mine {
    border-color: var(--accent, currentColor);
  }
  input[type='search'] {
    width: 100%;
    max-width: 24rem;
    margin-block: 0.5rem;
  }
</style>
