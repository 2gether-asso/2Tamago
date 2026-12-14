<script lang="ts">
  import { page } from '$app/state';
  import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';

  const PLACES: { href: string; label: MessageKey; icon: string }[] = [
    { href: '/village', label: 'nav.village', icon: '🌳' },
    { href: '/village/retired', label: 'nav.residence', icon: '🌅' },
    { href: '/airport', label: 'nav.airport', icon: '✈️' },
    { href: '/album', label: 'nav.album', icon: '📔' },
  ];

  /** The tab of the current page: the album tab also covers a single album page. */
  let current = $derived(
    PLACES.find(
      (place) =>
        page.url.pathname === place.href ||
        (place.href === '/album' && page.url.pathname.startsWith('/album/')),
    )?.href,
  );
</script>

<div class="places" role="navigation" aria-label={t('nav.places')}>
  {#each PLACES as place (place.href)}
    <a
      href={place.href}
      class:active={current === place.href}
      aria-current={current === place.href ? 'page' : undefined}
    >
      <span aria-hidden="true">{place.icon}</span>
      {t(place.label)}
    </a>
  {/each}
</div>

<style>
  .places {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-block: 0.5rem 1rem;
  }
  a {
    padding: 0.3rem 0.8rem;
    border: 1px solid var(--border, currentColor);
    border-radius: 999px;
    text-decoration: none;
    white-space: nowrap;
  }
  a.active {
    border-color: var(--accent, currentColor);
    font-weight: 600;
  }
</style>
