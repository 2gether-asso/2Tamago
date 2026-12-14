<script lang="ts">
  import { HAIRS, PATTERNS, traitsOf, type Hair, type Pattern, type PetState } from '@2tamago/core';
  import { game } from '#lib/game.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';

  let { pet }: { pet: PetState } = $props();

  let traits = $derived(traitsOf(pet));
  let hair = $derived(traits.hair ?? 'none');

  const choose = (pattern: Pattern, next: Hair) => game.act({ type: 'style', pattern, hair: next });
</script>

<h4>{t('home.look')}</h4>
<p class="muted">{t('home.look.pattern')}</p>
<div class="actions">
  {#each PATTERNS as pattern (pattern)}
    <button
      class:primary={traits.pattern === pattern}
      disabled={game.busy}
      onclick={() => choose(pattern, hair)}
    >
      {t(`pattern.${pattern}`)}
    </button>
  {/each}
</div>
<p class="muted">{t('home.look.hair')}</p>
<div class="actions">
  {#each HAIRS as option (option)}
    <button
      class:primary={hair === option}
      disabled={game.busy}
      onclick={() => choose(traits.pattern, option)}
    >
      {t(`hair.${option}`)}
    </button>
  {/each}
</div>
