<script lang="ts">
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import { selfAvatar } from '../../../inspect/src/webview/avatars';

  type Props = {
    site?: string;
    home?: string;
    email?: string;
    pagesOpen?: boolean;
    previewOpen?: boolean;
    ontogglepages?: () => void;
    ontogglepreview?: () => void;
    onsignout?: () => void;
  };

  let { site = '', home, email, pagesOpen = true, previewOpen = true, ontogglepages, ontogglepreview, onsignout }: Props = $props();

  const me = $derived(selfAvatar(email));
</script>

<header class="toolbar" data-testid="toolbar">
  <div class="tb-left">
    <svelte:element this={home ? 'a' : 'span'} class="logo" href={home} title="Feega Studio" aria-label="Feega Studio" data-testid="studio-home">
      <svg viewBox="36 36 228 228" width="16" height="16" fill="#FF5100" aria-hidden="true">
        <path id="lobe" d="M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z" />
        <use href="#lobe" transform="rotate(90 150 150)" />
        <use href="#lobe" transform="rotate(180 150 150)" />
        <use href="#lobe" transform="rotate(270 150 150)" />
      </svg>
    </svelte:element>
    {#if ontogglepages}
      <button type="button" class="icon" class:on={pagesOpen} title="Pages" aria-label="Toggle sidebar" data-testid="left-toggle" onclick={ontogglepages}><PanelLeft size={15} /></button>
    {/if}
    {#if site}<span class="site" data-testid="studio-site-name">{site}</span>{/if}
  </div>
  <div class="tb-right">
    {#if onsignout}<button type="button" class="out" data-testid="sign-out" onclick={onsignout}>Sign out</button>{/if}
    <span class="avatar" style={`--peer:${me.colour}`} title={me.title} aria-label={me.title} data-testid="self-avatar">{me.initials}</span>
    {#if ontogglepreview}
      <button type="button" class="icon" class:on={previewOpen} title="Preview" aria-label="Preview" data-testid="bar-toggle" onclick={ontogglepreview}><PanelRight size={15} /></button>
    {/if}
  </div>
</header>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: none;
    height: 40px;
    box-sizing: border-box;
    padding: 0 var(--ui-space-2);
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .tb-left,
  .tb-right {
    display: flex;
    align-items: center;
    flex: 1 1 0;
    gap: 4px;
  }

  .tb-right {
    justify-content: flex-end;
  }

  .logo,
  .icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .logo:hover,
  .icon:hover,
  .icon.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .out {
    padding: 4px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .out:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .site {
    margin-left: 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .avatar {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin-right: 4px;
    border-radius: 50%;
    background: var(--peer, var(--ui-input));
    color: #fff;
    font-size: 10px;
    font-weight: 600;
  }
</style>
