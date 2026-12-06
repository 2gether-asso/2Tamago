<script lang="ts">
  import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';

  const TOPICS: { id: string; q: MessageKey; a: MessageKey }[] = [
    { id: 'needs', q: 'guide.needs.q', a: 'guide.needs.a' },
    { id: 'discipline', q: 'guide.discipline.q', a: 'guide.discipline.a' },
    { id: 'bond', q: 'guide.bond.q', a: 'guide.bond.a' },
    { id: 'growth', q: 'guide.growth.q', a: 'guide.growth.a' },
    { id: 'coins', q: 'guide.coins.q', a: 'guide.coins.a' },
    { id: 'walks', q: 'guide.walks.q', a: 'guide.walks.a' },
  ];
</script>

<h1>{t('guide.title')}</h1>
<p class="muted">{t('guide.intro')}</p>

{#each TOPICS as topic (topic.id)}
  <section class="card" id={topic.id}>
    <h2>{t(topic.q)}</h2>
    <p>{t(topic.a)}</p>
  </section>
{/each}

<style>
  section.card {
    margin-block: 1rem;
    scroll-margin-top: 4rem;
  }
</style>
