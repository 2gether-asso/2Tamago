<script lang="ts">
  import { untrack } from 'svelte';
  import '@fontsource-variable/inter';
  import '@fontsource/bungee';
  import '../app.css';
  import favicon from '#lib/assets/favicon.svg';
  import FeedbackModal from '#lib/components/FeedbackModal.svelte';
  import EventsBanner from '#lib/components/EventsBanner.svelte';
  import SearchModal from '#lib/components/SearchModal.svelte';
  import PlacesNav from '#lib/components/PlacesNav.svelte';
  import InstallPrompt from '#lib/components/InstallPrompt.svelte';
  import { events } from '#lib/events.svelte.ts';
  import Toasts from '#lib/components/Toasts.svelte';
  import { clientConfig } from '#lib/client-config.svelte.ts';
  import { api } from '#lib/api.ts';
  import { game } from '#lib/game.svelte.ts';
  import CompanionSwitcher from '#lib/components/CompanionSwitcher.svelte';
  import { i18n, t, type Locale, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import { push } from '#lib/push.svelte.ts';
  import { theme } from '#lib/theme.svelte.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();
  let error = $state<string | null>(null);
  let feedbackOpen = $state(false);
  let searchOpen = $state(false);

  /** Ctrl+K (or ⌘K) opens the search from anywhere, once signed in. */
  function onShortcut(event: KeyboardEvent) {
    if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || !game.player)
      return;
    event.preventDefault();
    searchOpen = !searchOpen;
  }

  const NAV: { href: string; label: MessageKey; icon: string }[] = [
    { href: '/', label: 'nav.home', icon: '🏠' },
    { href: '/village', label: 'nav.village', icon: '🌳' },
    { href: '/walks', label: 'nav.walks', icon: '🥾' },
    { href: '/sheet', label: 'nav.sheet', icon: '📋' },
    { href: '/contests', label: 'nav.contests', icon: '🏆' },
    { href: '/work', label: 'nav.work', icon: '💼' },
    { href: '/shop', label: 'nav.shop', icon: '🛍️' },
    { href: '/journal', label: 'nav.journal', icon: '📜' },
    { href: '/album', label: 'nav.album', icon: '📔' },
  ];

  let nav = $derived<typeof NAV>(
    game.player?.isAdmin ? [...NAV, { href: '/admin', label: 'nav.admin', icon: '🛠️' }] : NAV,
  );
  let isLogin = $derived(page.url.pathname.startsWith('/login'));

  /** The pages about one companion: they have the switcher, and start over when it changes. */
  const PET_PAGES = new Set(['/', '/sheet', '/walks', '/contests', '/work', '/room']);
  let petPage = $derived(PET_PAGES.has(page.url.pathname));
  let petKey = $derived(petPage ? game.snapshot?.id : undefined);

  // A notification about one of two companions opens the app on it.
  $effect(() => {
    const wanted = page.url.searchParams.get('pet');
    if (wanted) untrack(() => game.select(wanted));
  });
  $effect(() => {
    if (page.url.pathname !== '/') game.adopting = false;
  });

  /** The menu entry a page belongs to: `/village/abc` is in the village, `/players/…` too. */
  const SECTION_OF: Record<string, string> = { players: '/village', airport: '/village' };
  function sectionOf(pathname: string): string {
    const first = pathname.split('/')[1] ?? '';
    return pathname === '/' ? '/' : (SECTION_OF[first] ?? `/${first}`);
  }
  let section = $derived(sectionOf(page.url.pathname));
  /** Sections with their own navigation: the menu entry is one tap away, no extra link back. */
  const OWN_NAV = new Set(['/admin']);
  /** Pages with the places tabs (village, residence, airport, album): they replace the back link. */
  const PLACES_PAGES = new Set(['/village', '/village/retired', '/airport', '/album']);
  /** Sub-pages get a way back to the page of their menu entry. */
  let back = $derived(
    page.url.pathname !== section &&
      !PLACES_PAGES.has(page.url.pathname) &&
      !OWN_NAV.has(section) &&
      nav.find((item) => item.href === section)
      ? section
      : null,
  );
  let places = $derived(
    PLACES_PAGES.has(page.url.pathname) || page.url.pathname.startsWith('/album/'),
  );
  let backItem = $derived(nav.find((item) => item.href === back));

  // On a narrow screen the menu scrolls: keep the current entry in view.
  $effect(() => {
    void section;
    document.querySelector('nav a[aria-current="page"]')?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
    });
  });

  const THEME_UI: Record<typeof theme.choice, { icon: string; label: MessageKey }> = {
    system: { icon: '🌗', label: 'theme.system' },
    light: { icon: '☀️', label: 'theme.light' },
    dark: { icon: '🌙', label: 'theme.dark' },
  };
  let themeUi = $derived(THEME_UI[theme.choice]);
  let otherLocale = $derived<Locale>(i18n.locale === 'fr' ? 'en' : 'fr');

  $effect(() => theme.init());
  $effect(() => {
    document.documentElement.lang = i18n.locale;
  });

  // The number of things the companion needs, on the icon of the installed app.
  $effect(() => {
    const count = game.alertCount;
    const badge = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0) void badge.setAppBadge?.(count).catch(() => {});
    else void badge.clearAppBadge?.().catch(() => {});
  });

  // Only for someone signed in: the bonuses are not shown on the login page.
  $effect(() => {
    if (game.loaded) events.start();
  });

  $effect(() => {
    if (isLogin || game.loaded) return;
    game
      .load()
      .then((signedIn) => {
        if (!signedIn) void goto('/login');
      })
      .catch((e: Error) => (error = e.message));
  });

  async function logout() {
    await push.forget();
    await api.logout();
    game.signOut();
    events.stop();
    await goto('/login');
  }
</script>

<svelte:window onkeydown={onShortcut} />

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>2Tamago</title>
</svelte:head>

{#snippet themeToggle()}
  <button
    class="icon-button"
    onclick={() => theme.cycle()}
    title={t('theme.cycle', { label: t(themeUi.label) })}
    aria-label={t(themeUi.label)}
  >
    {themeUi.icon}
  </button>
  <button
    class="icon-button lang"
    onclick={() => i18n.set(otherLocale)}
    title="{t('lang.switch')} : {t(`lang.${otherLocale}`)}"
    aria-label="{t('lang.switch')} : {t(`lang.${otherLocale}`)}"
    lang={otherLocale}
  >
    {otherLocale.toUpperCase()}
  </button>
{/snippet}

{#if isLogin}
  <div class="login-theme">{@render themeToggle()}</div>
  {@render children()}
{:else}
  <header>
    <a class="brand" href="/">
      <span aria-hidden="true">🥚</span> <span class="name">2Tamago</span>
    </a>
    {#if game.player}
      <div class="who">
        <span class="coins" title={t('header.coins')}>🪙 {game.player.coins}</span>
        <a class="who-name" href="/players/{game.player.id}" title={t('profile.mine')}>
          {game.player.displayName}
        </a>
        <a class="who-name" href="/account">{t('account.link')}</a>
        <button class="link" onclick={logout}>{t('header.logout')}</button>
        <a
          class="icon-button guide"
          href="/guide"
          title={t('header.guide')}
          aria-label={t('header.guide')}
        >
          ❓
        </a>
        <button
          class="icon-button"
          onclick={() => (searchOpen = true)}
          title={t('search.open')}
          aria-label={t('search.open')}
          aria-keyshortcuts="Control+K Meta+K"
        >
          🔍
        </button>
        {#if clientConfig.feedbackEnabled}
          <button
            class="icon-button"
            onclick={() => (feedbackOpen = true)}
            title={t('feedback.title')}
            aria-label={t('feedback.title')}
          >
            💬
          </button>
        {/if}
        {@render themeToggle()}
      </div>
    {:else}
      {@render themeToggle()}
    {/if}
  </header>

  <main>
    {#if error}
      <div class="card">
        <p>{error}</p>
        <button onclick={() => location.reload()}>{t('common.retry')}</button>
      </div>
    {:else if game.loaded}
      <EventsBanner />
      {#if places}<PlacesNav />{/if}
      {#if back && backItem}
        <a class="back" href={back}>← {t(backItem.label)}</a>
      {/if}
      {#if page.url.pathname === '/'}<InstallPrompt />{/if}
      {#if petPage}<CompanionSwitcher home={page.url.pathname === '/'} />{/if}
      {#key petKey}
        {@render children()}
      {/key}
    {:else}
      <p class="muted">{t('common.loading')}</p>
    {/if}
  </main>

  <nav>
    {#each nav as item (item.href)}
      <a
        href={item.href}
        class:active={section === item.href}
        aria-current={section === item.href ? 'page' : undefined}
      >
        <span aria-hidden="true">{item.icon}</span>
        {t(item.label)}
      </a>
    {/each}
  </nav>
{/if}

{#if game.player}
  <SearchModal bind:open={searchOpen} />
{/if}

{#if clientConfig.feedbackEnabled}
  <FeedbackModal bind:open={feedbackOpen} />
{/if}
<Toasts />

<style>
  header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.4rem 1rem;
    padding: 0.8rem 1rem;
    max-width: 56rem;
    margin: 0 auto;
  }
  .brand {
    white-space: nowrap;
    font-family: var(--font-brand);
    font-size: 1.35rem;
    text-decoration: none;
  }
  .brand .name {
    background: linear-gradient(90deg, var(--accent), var(--accent-3));
    background-clip: text;
    -webkit-background-clip: text;
    color: transparent;
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.2rem 0.8rem;
    align-items: center;
  }
  .who-name {
    color: var(--muted);
    text-decoration: none;
  }
  .who-name:hover {
    color: var(--accent);
    text-decoration: underline;
  }
  .coins {
    font-weight: 700;
    padding: 0.15rem 0.7rem;
    border-radius: var(--radius-pill);
    background: var(--surface);
    border: 1px solid var(--border);
  }
  .icon-button {
    padding: 0.25rem 0.6rem;
    font-size: 1.05rem;
    line-height: 1.3;
  }
  .guide {
    text-decoration: none;
  }
  .lang {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .login-theme {
    position: fixed;
    top: 0.8rem;
    right: 1rem;
    z-index: 1;
  }
  .back {
    display: inline-block;
    margin: 0.2rem 0 0.8rem;
    color: var(--muted);
    text-decoration: none;
  }
  .back:hover {
    color: var(--accent);
    text-decoration: underline;
  }
  main {
    max-width: 56rem;
    margin: 0 auto;
    padding: 0 1rem 8rem;
  }
  nav {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    gap: 0.1rem;
    /* One row, scrolling sideways when the entries do not fit (no tall wrapped bar). */
    overflow-x: auto;
    scrollbar-width: none;
    padding: 0.4rem 0.4rem calc(0.4rem + env(safe-area-inset-bottom, 0px));
    background: color-mix(in srgb, var(--surface) 82%, transparent);
    backdrop-filter: blur(16px) saturate(140%);
    border-top: 1px solid var(--border);
  }
  /* Centred while it fits, still scrollable from its start when it does not. */
  nav a:first-child {
    margin-left: auto;
  }
  nav a:last-child {
    margin-right: auto;
  }
  nav a {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: 1 1 0;
    min-width: 4rem;
    max-width: 5.5rem;
    padding: 0.3rem 0.2rem;
    border-radius: var(--radius-md);
    font-size: 0.7rem;
    text-align: center;
    overflow-wrap: anywhere;
    font-weight: 600;
    color: var(--muted);
    text-decoration: none;
    transition:
      color 0.15s,
      background 0.15s;
  }
  nav a span {
    font-size: 1.25rem;
    transition: transform 0.15s;
  }
  nav a.active {
    color: var(--accent);
    background: rgb(var(--accent-rgb) / 0.14);
  }
  nav a.active span {
    transform: translateY(-2px) scale(1.1);
  }
</style>
