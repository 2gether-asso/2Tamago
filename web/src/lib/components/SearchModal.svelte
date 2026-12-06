<script lang="ts">
  import { SEARCH_LIMITS, type SearchResults } from '@2tamago/core/contracts';
  import { SPECIES_LABELS } from '@2tamago/core';
  import { goto } from '$app/navigation';
  import { api } from '#lib/api.ts';
  import PetSprite from '#lib/components/PetSprite.svelte';
  import { t } from '#lib/i18n/index.svelte.ts';

  interface Props {
    open: boolean;
  }
  let { open = $bindable(false) }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let input = $state<HTMLInputElement>();
  let query = $state('');
  let results = $state.raw<SearchResults>({ players: [], pets: [] });
  let failed = $state(false);
  let searched = $state('');

  let text = $derived(query.trim());
  let ready = $derived(text.length >= SEARCH_LIMITS.minLength);
  /** Every result as a link, in the order they are listed (for the arrow keys). */
  let links = $derived([
    ...results.pets.map((pet) => `/village/${pet.petId}`),
    ...results.players.map((player) => `/players/${player.id}`),
  ]);
  let active = $state(0);

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      input?.select();
    } else if (!open && dialog.open) dialog.close();
  });

  // Search a moment after the last key, ignoring answers that arrive late.
  $effect(() => {
    const current = text;
    if (!open || current.length < SEARCH_LIMITS.minLength) {
      results = { players: [], pets: [] };
      searched = '';
      return;
    }
    const timer = setTimeout(() => {
      api
        .search(current)
        .then((found) => {
          if (current !== text) return;
          results = found;
          searched = current;
          failed = false;
          active = 0;
        })
        .catch(() => (failed = true));
    }, 200);
    return () => clearTimeout(timer);
  });

  function go(href: string) {
    open = false;
    void goto(href);
  }

  function onKeydown(event: KeyboardEvent) {
    if (links.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + links.length) % links.length;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(links[active]!);
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="card"
  onclose={() => (open = false)}
  aria-labelledby="search-title"
>
  <h2 id="search-title" class="sr-only">{t('search.title')}</h2>
  <input
    bind:this={input}
    bind:value={query}
    onkeydown={onKeydown}
    type="search"
    placeholder={t('search.placeholder')}
    aria-label={t('search.title')}
    autocomplete="off"
    maxlength="60"
  />
  {#if failed}
    <p class="muted">{t('search.failed')}</p>
  {:else if !ready}
    <p class="muted">{t('search.hint', { min: SEARCH_LIMITS.minLength })}</p>
  {:else if searched === text && links.length === 0}
    <p class="muted">{t('search.none')}</p>
  {/if}
  {#if results.pets.length > 0}
    <h3>{t('search.pets')}</h3>
    <ul>
      {#each results.pets as pet, i (pet.petId)}
        <li>
          <a
            href="/village/{pet.petId}"
            class:active={active === i}
            onclick={(event) => {
              event.preventDefault();
              go(`/village/${pet.petId}`);
            }}
          >
            <PetSprite
              species={pet.species}
              stage={pet.stage}
              form={null}
              color={pet.color}
              mood="ok"
              size={36}
            />
            <span>
              <strong>{pet.name}</strong>
              <small class="muted">
                {SPECIES_LABELS[pet.species]} · {pet.ownerName}
                {#if pet.status === 'retired'}· {t('search.retired')}{/if}
              </small>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
  {#if results.players.length > 0}
    <h3>{t('search.players')}</h3>
    <ul>
      {#each results.players as player, j (player.id)}
        <li>
          <a
            href="/players/{player.id}"
            class:active={active === results.pets.length + j}
            onclick={(event) => {
              event.preventDefault();
              go(`/players/${player.id}`);
            }}
          >
            <span aria-hidden="true">👤</span>
            <strong>{player.displayName}</strong>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
  <button class="link" onclick={() => (open = false)}>{t('search.close')}</button>
</dialog>

<style>
  dialog {
    width: min(32rem, calc(100vw - 2rem));
    margin: 4rem auto auto;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.45);
  }
  input {
    width: 100%;
    box-sizing: border-box;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.2rem;
  }
  a {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.35rem 0.5rem;
    border-radius: var(--radius-md);
    text-decoration: none;
    color: inherit;
  }
  a span {
    display: grid;
  }
  a.active,
  a:hover {
    background: rgb(var(--accent-rgb) / 0.14);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
