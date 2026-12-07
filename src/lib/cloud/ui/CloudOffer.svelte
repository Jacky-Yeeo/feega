<script lang="ts">
  import { _ } from 'svelte-i18n';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import { DASHBOARD_PATH } from '$lib/settings/paths';
  import type { Offer } from '../client/boot-view';

  type Props = { title: string; body: string; offer: Offer };

  let { title, body, offer }: Props = $props();
</script>

<section class="offer" data-testid="cloud-offer">
  <div class="art" aria-hidden="true">
    <div class="laptop"><span>{$_('app.cloud.boot.deviceLaptop')}</span></div>
    <div class="wire"><FeegaMark size={28} /></div>
    <div class="phone"><span>{$_('app.cloud.boot.devicePhone')}</span></div>
  </div>

  <div class="copy">
    <h1>{title}</h1>
    <p class="body">{body}</p>
  </div>

  <div class="actions">
    <a class="fd-pill primary" href={offer.upgradeHref} data-testid="offer-upgrade">{$_('app.cloud.boot.upgrade')}</a>
    <a class="fd-pill" href={offer.computerHref} data-testid="offer-computer">{$_('app.cloud.boot.openOnComputer')}</a>
  </div>

  <a class="back" href={DASHBOARD_PATH}>{$_('app.cloud.boot.back')}</a>
</section>

<style>
  .offer {
    display: flex;
    flex-direction: column;
    gap: 28px;
    max-width: 720px;
    margin: 0 auto;
    padding: 24px 0;
    color: var(--sx-ink);
  }

  .art {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 36px 8px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--sx-tint-blue);
  }

  .laptop,
  .phone {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 12px;
    border: 1px solid var(--sx-line-strong);
    background: #0d0d0d;
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  .laptop {
    flex: 3;
    height: 120px;
    border-radius: 12px 12px 4px 4px;
  }

  .phone {
    flex: 1;
    height: 120px;
    border-radius: 14px;
  }

  .wire {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    color: var(--sx-blue);
  }

  h1 {
    margin: 0;
    font-size: clamp(34px, 9vw, 56px);
    font-weight: var(--sx-w-title);
    letter-spacing: -0.04em;
    line-height: 0.98;
    text-transform: lowercase;
  }

  .body {
    max-width: 520px;
    margin: 16px 0 0;
    font-size: 17px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .back {
    width: fit-content;
    font-size: 14px;
    color: var(--sx-ink-2);
  }
</style>
