<script lang="ts">
  import { Popover } from 'bits-ui';
  import { Gate, Item, STUDIO_LABEL, StudioState, type Menu } from './handoff-menu';

  export type HandoffMenuProps = {
    menu: Menu;
    onshow: () => void;
    onsignin: () => void;
    oninvite: () => void;
    onstudio: () => void;
    onsite: (url: string) => void;
  };

  let { menu, onshow, onsignin, oninvite, onstudio, onsite }: HandoffMenuProps = $props();

  let open = $state(false);

  const closing = (action: () => void) => () => {
    action();
    open = false;
  };
</script>

<Popover.Root bind:open onOpenChange={(next) => next && onshow()}>
  <Popover.Trigger class="handoff-trigger" title="Hand off the client version of this site" data-testid="handoff-button">Client Handoff</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover" align="end" sideOffset={8} data-testid="handoff-popover">
      <div class="head">
        <h3>Client Handoff</h3>
        <span class="status" class:on={menu.studio === StudioState.Ready} data-testid="handoff-studio-state">{STUDIO_LABEL[menu.studio]}</span>
      </div>
      {#if menu.site}
        <button type="button" class="site" title="Open the live site" data-testid="handoff-site" onclick={() => onsite(menu.site!)}>{menu.site}</button>
      {:else}
        <p class="note" data-testid="handoff-site-none">No live site address found. Setup asks for it.</p>
      {/if}
      <p class="note" data-testid="handoff-note">{menu.note}</p>

      {#if menu.items[Item.SignIn] === Gate.Open}
        <button type="button" class="primary big" data-testid="handoff-signin" onclick={onsignin}>Sign in</button>
        <p class="note small">The editor works without signing in.</p>
      {/if}
      {#if menu.items[Item.Setup] === Gate.Open}
        <button type="button" class="primary big" data-testid="handoff-setup" onclick={closing(oninvite)}>{menu.studio === StudioState.NotSetUp ? 'Set up and invite client' : 'Finish setup'}</button>
      {/if}
      {#if menu.items[Item.Invite] === Gate.Open}
        <button type="button" class="primary big" data-testid="handoff-invite" onclick={closing(oninvite)}>Invite client</button>
      {/if}
      {#if menu.items[Item.OpenStudio] === Gate.Open}
        <button type="button" class="secondary" data-testid="handoff-studio" onclick={closing(onstudio)}>Open in Studio</button>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.handoff-trigger) {
    height: 28px;
    flex: none;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  :global(.handoff-trigger:hover),
  :global(.handoff-trigger[data-state='open']) {
    background: color-mix(in srgb, var(--ui-input) 80%, var(--ui-text));
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .note {
    color: var(--ui-text-2);
  }

  .small {
    font-size: var(--ui-text-xs);
  }

  .status {
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .status.on {
    background: #30d158;
    color: #04210e;
  }

  .site {
    overflow: hidden;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .primary,
  .secondary {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .primary {
    background: var(--ui-accent);
    color: #fff;
  }

  .secondary {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
