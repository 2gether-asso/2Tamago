<script lang="ts">
  import { consultationBill } from '@2tamago/core';
  import { api } from '#lib/api.ts';
  import { game } from '#lib/game.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';

  interface Props {
    onconfirm: () => void;
    onclose: () => void;
  }
  let { onconfirm, onclose }: Props = $props();

  /** The balance when the dialog opens: the server does the final sum. */
  const pot = api.pot();
</script>

<div class="backdrop" role="presentation">
  <div class="card dialog" role="dialog" aria-modal="true" aria-label={t('care.doctor.title')}>
    <h2>{t('care.doctor.title')}</h2>
    <p>{t('care.doctor.intro', { price: game.rules?.consultationPrice ?? 30 })}</p>
    {#await pot}
      <p class="muted">{t('common.loading')}</p>
    {:then { balance }}
      {#if game.rules}
        {@const bill = consultationBill(balance, game.rules)}
        {@const short = (game.player?.coins ?? 0) < bill.due}
        <p class="muted">
          {t('care.doctor.bill', { pot: balance, refund: bill.refund, due: bill.due })}
        </p>
        {#if short}<p class="muted">{t('error.not_enough_coins')}</p>{/if}
        <button class="primary" disabled={game.busy || short} onclick={onconfirm}>
          {t('care.doctor.confirm')}
        </button>
      {/if}
    {:catch error}
      <p>{error.message}</p>
    {/await}
    <button onclick={onclose}>{t('care.cancel')}</button>
  </div>
</div>

<style>
  button {
    display: block;
    width: 100%;
    margin-top: 0.5rem;
  }
</style>
