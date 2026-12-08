<script lang="ts">
  import type { AppOffer } from '../host/app-offers';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';

  let { apps, current, onpick, onclose }: { apps: AppOffer[]; current: string | null; onpick: (path: string) => void; onclose: () => void } = $props();
</script>

<Dialog label="Choose an app" testid="app-picker" size={DialogSize.Small} onescape={onclose} onclose={onclose}>
  <header>
    <h2>Which app should Feega open?</h2>
    <p>This repository holds {apps.length} apps.</p>
  </header>
  <ul>
    {#each apps as app (app.path)}
      <li>
        <button type="button" class="app" class:current={app.path === current} data-testid="app-option" data-app={app.path} onclick={() => onpick(app.path)}>
          {#if app.icon}<img src={app.icon} alt="" />{:else}<span class="glyph">{app.name.replace(/^@[^/]+\//, '').charAt(0).toUpperCase()}</span>{/if}
          <span class="text"><strong>{app.name}</strong><span>{app.path}</span></span>
          <span class="framework">{app.framework}</span>
        </button>
      </li>
    {/each}
  </ul>
</Dialog>

<style>
  header {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--ui-text-2, var(--ui-text));
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: 0;
    margin: 0;
    list-style: none;
  }

  .app {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    width: 100%;
    padding: var(--ui-space-3);
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .app:hover {
    filter: brightness(1.1);
  }

  .app.current {
    border-color: var(--ui-text-3);
  }

  img,
  .glyph {
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: var(--ui-radius-sm);
    object-fit: contain;
  }

  .glyph {
    display: grid;
    place-items: center;
    background: var(--ui-panel);
    color: var(--ui-text-2, var(--ui-text));
    font-weight: 600;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .text span {
    overflow: hidden;
    color: var(--ui-text-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .framework {
    color: var(--ui-text-3);
  }
</style>
