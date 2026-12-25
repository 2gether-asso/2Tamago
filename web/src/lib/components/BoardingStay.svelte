<script lang="ts">
  import { nextBoardingAt } from '@2tamago/core';
  import { intlTag, t } from '#lib/i18n/index.svelte.ts';
  import { game } from '#lib/game.svelte.ts';

  interface Props {
    petName: string;
    /** The pet can leave (hatched and at home). */
    available: boolean;
  }
  let { petName, available }: Props = $props();

  let price = $derived(game.rules?.boardingPrice ?? 250);
  let hours = $derived(game.rules?.boardingHours ?? 48);
  let nextAt = $derived(
    game.rules && game.pet
      ? nextBoardingAt(game.pet, game.now + game.clockOffset, game.rules)
      : null,
  );
  let dateFormat = $derived(new Intl.DateTimeFormat(intlTag(), { dateStyle: 'long' }));
</script>

<h4>{t('home.boarding.title')}</h4>
<p class="muted">
  {t('home.boarding.intro', {
    name: petName,
    hours,
    days: Math.round((game.rules?.boardingCooldownHours ?? 168) / 24),
  })}
</p>
{#if nextAt !== null}
  <p class="muted">{t('home.boarding.cooldown', { date: dateFormat.format(nextAt) })}</p>
{/if}
<button
  disabled={!available || game.busy || nextAt !== null || (game.player?.coins ?? 0) < price}
  onclick={() =>
    confirm(t('home.boarding.confirm', { name: petName, price })) &&
    game.act({ type: 'startBoarding' })}
>
  {t('home.boarding.start', { price })}
</button>
