<script lang="ts">
  import { _ } from 'svelte-i18n';
  import CheckIcon from '@lucide/svelte/icons/check';
  import CopyIcon from '@lucide/svelte/icons/copy';
  import { DOWNLOADS, NPX_COMMAND } from '$lib/desktop-downloads';

  const COPIED_MS = 1500;

  let copied = $state(false);

  async function copy() {
    await navigator.clipboard.writeText(NPX_COMMAND);
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }
</script>

<section class="card" data-testid="download-card">
  <h2>{$_('app.download.title')}</h2>
  <p class="emailed">{$_('app.download.emailed')}</p>

  <div class="buttons">
    {#each DOWNLOADS as item (item.os)}
      <a class="os" href={item.href} data-testid={`download-${item.os}`}>{item.label}</a>
    {/each}
  </div>

  <div class="code">
    <code>{NPX_COMMAND}</code>
    <button type="button" data-testid="download-copy" aria-label={copied ? $_('app.download.copied') : $_('app.download.copy')} onclick={copy}>
      {#if copied}<CheckIcon size={16} aria-hidden="true" />{:else}<CopyIcon size={16} aria-hidden="true" />{/if}
    </button>
  </div>
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 24px;
    border: 1px solid rgb(255 81 0 / 0.45);
    border-radius: var(--sx-radius-xl);
    background: var(--sx-tint-accent);
    color: #fff;
  }

  h2 {
    margin: 0;
    font-size: 34px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1;
    text-transform: lowercase;
  }

  .emailed {
    margin: 0;
    font-size: 15px;
    color: var(--sx-ink-2);
  }

  .buttons {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .os {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 48px;
    border-radius: 999px;
    background: #fff;
    color: #000;
    font-size: 16px;
    font-weight: 600;
    text-decoration: none;
  }

  .code {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 10px 10px 16px;
    border: 1px solid var(--sx-line);
    border-radius: 12px;
    background: rgb(0 0 0 / 0.35);
  }

  code {
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 15px;
  }

  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 8px;
    background: rgb(255 255 255 / 0.1);
    color: #fff;
    cursor: pointer;
  }

  @media (min-width: 720px) {
    .emailed {
      display: none;
    }
  }
</style>
