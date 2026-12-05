<script lang="ts">
  import type { DepartureTicket } from '@2tamago/core/contracts';
  import { api } from '#lib/api.ts';
  import { ageInDays, DESTINATION_KEYS, flightOf } from '#lib/airport.ts';
  import { stageLabel } from '#lib/texts.ts';
  import { intlTag, t } from '#lib/i18n/index.svelte.ts';

  let query = $state('');
  let tickets = $state.raw<DepartureTicket[] | null>(null);
  let error = $state<string | null>(null);
  let format = $derived(new Intl.DateTimeFormat(intlTag(), { dateStyle: 'long' }));
  let mine = $derived((tickets ?? []).filter((ticket) => ticket.mine));
  let others = $derived((tickets ?? []).filter((ticket) => !ticket.mine));
  let searching = $derived(query.trim() !== '');

  // Searching is done by the API: the list is capped, a search must reach every ticket.
  $effect(() => {
    const q = query.trim();
    let stale = false;
    const timer = setTimeout(
      () => {
        api
          .departures(q)
          .then((list) => {
            if (stale) return;
            tickets = list;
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

{#snippet ticketCard(ticket: DepartureTicket)}
  {@const flight = flightOf(ticket.petId)}
  <article class="card ticket" class:mine={ticket.mine}>
    <header>
      <small class="muted">✈️ {t('airport.ticket')}</small>
      <small>{t('airport.flight', { number: flight.number })}</small>
    </header>
    <dl>
      <dt>{t('airport.passenger')}</dt>
      <dd><strong>{ticket.name}</strong></dd>
      <dt>{t('airport.owner')}</dt>
      <dd><a href="/players/{ticket.ownerId}">{ticket.ownerName}</a></dd>
      <dt>{t('airport.to')}</dt>
      <dd>{t(DESTINATION_KEYS[flight.destination]!)}</dd>
      <dt>{t('airport.departure')}</dt>
      <dd>{format.format(ticket.endedAt)}</dd>
    </dl>
    <footer class="muted">
      <small>
        {t('airport.age', {
          count: ageInDays(ticket.bornAt, ticket.endedAt),
          stage: stageLabel(ticket.stage),
        })}
        · {t('airport.mistakes', { count: ticket.careMistakes })}
      </small>
    </footer>
  </article>
{/snippet}

<h1>{t('airport.title')}</h1>
<p class="muted">{t('airport.intro')}</p>
<p><a href="/village">{t('visit.back')}</a></p>

<input
  type="search"
  bind:value={query}
  placeholder={t('airport.search')}
  aria-label={t('airport.search')}
/>

{#if error}
  <p class="card">{error}</p>
{:else if tickets === null}
  <p class="muted">{t('common.loading')}</p>
{:else if tickets.length === 0}
  <p class="card">{searching ? t('airport.no_match') : t('airport.empty')}</p>
{:else}
  <h2>{t('airport.mine')}</h2>
  {#if mine.length === 0}
    {#if !searching}<p class="muted">{t('airport.mine_empty')}</p>{/if}
  {:else}
    <div class="grid">
      {#each mine as ticket (ticket.petId)}{@render ticketCard(ticket)}{/each}
    </div>
  {/if}

  {#if others.length > 0}
    <h2>{t('airport.others')}</h2>
    <div class="grid">
      {#each others as ticket (ticket.petId)}{@render ticketCard(ticket)}{/each}
    </div>
  {/if}
{/if}

<style>
  .ticket {
    border-style: dashed;
  }
  .ticket header {
    display: flex;
    justify-content: space-between;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.15rem 0.75rem;
    margin: 0.5rem 0;
  }
  dt {
    color: var(--muted, inherit);
    font-size: 0.8em;
  }
  dd {
    margin: 0;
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
