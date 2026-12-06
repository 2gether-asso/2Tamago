<script lang="ts">
  import { characterSheet, QUEST_STEPS } from '@2tamago/core';
  import { game } from '#lib/game.svelte.ts';
  import { intlTag, t } from '#lib/i18n/index.svelte.ts';
  import { walkEventText, zoneLabel } from '#lib/texts.ts';

  let pet = $derived(game.pet);
  let sheet = $derived(pet && pet.stage !== 'egg' ? characterSheet(pet) : null);
  let dateTime = $derived(
    new Intl.DateTimeFormat(intlTag(), { dateStyle: 'medium', timeStyle: 'short' }),
  );
  /** Latest first. */
  let log = $derived(sheet ? [...sheet.history].reverse() : []);
</script>

<h1>{t('rpg.walks.title')}</h1>
<p class="muted">{t('rpg.walks.intro')}</p>

{#if !pet || !sheet}
  <p class="card">{t('rpg.walks.none')}</p>
{:else}
  <section class="card">
    <h2>{t('rpg.quests')}</h2>
    {#each sheet.quests as quest (quest.id)}
      <div class="quest">
        <strong>
          {t(`rpg.quest.${quest.id}`)}
          <small class="muted">
            {quest.done
              ? `✅ ${t('rpg.quest_done')}`
              : quest.step === 0
                ? ''
                : t('rpg.quest_progress', { step: quest.step, steps: quest.steps })}
          </small>
        </strong>
        {#if quest.step === 0}
          <span class="muted">{t('rpg.quest_unknown')}</span>
        {:else}
          <ol>
            {#each QUEST_STEPS[quest.id].slice(0, quest.step) as story (story)}
              <li>{walkEventText(story, pet.name)}</li>
            {/each}
          </ol>
          {#if !quest.done}
            <span class="muted">{t(`rpg.quest.${quest.id}.hint`)}</span>
          {/if}
        {/if}
      </div>
    {/each}
  </section>

  <section class="card">
    <h2>{t('rpg.walks.log')}</h2>
    {#if log.length === 0}
      <p class="muted">{t('rpg.history_empty')}</p>
    {:else}
      <ul class="log">
        {#each log as entry (entry.at)}
          <li>
            <small class="muted">{dateTime.format(entry.at)} · {zoneLabel(entry.zone)}</small>
            <span>{walkEventText(entry.event, pet.name)}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  section.card {
    margin-block: 1rem;
  }
  .quest {
    display: grid;
    gap: 0.3rem;
    margin-bottom: 1rem;
  }
  ol {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    gap: 0.3rem;
  }
  .log {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }
  .log li {
    display: grid;
  }
</style>
