<script lang="ts">
  import { Popover } from 'bits-ui';
  import ScheduleBox from './ScheduleBox.svelte';
  import { Gate, Item, type Menu } from './publish-menu';

  export type PublishMenuProps = {
    menu: Menu;
    onshow: () => void;
    onsignin: () => void;
    onpublish: () => void;
    onschedule: (runAt: string) => void;
    oninvite: () => void;
    onstudio: () => void;
    onsite: (url: string) => void;
  };

  let { menu, onshow, onsignin, onpublish, onschedule, oninvite, onstudio, onsite }: PublishMenuProps = $props();

  let open = $state(false);

  const publish = $derived(menu.items[Item.Publish]);
  const closing = (action: () => void) => () => {
    action();
    open = false;
  };
</script>

<Popover.Root bind:open onOpenChange={(next) => next && onshow()}>
  <Popover.Trigger class="publish-trigger" title="Publish this site" data-testid="publish-button">Publish</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover" align="end" sideOffset={8} data-testid="publish-popover">
      <div class="head">
        <h3>Site</h3>
        <span class="status" class:on={menu.registered} data-testid="publish-registered">{menu.registered ? 'Studio' : 'Not a Studio'}</span>
      </div>
      {#if menu.site}
        <button type="button" class="site" title="Open the live site" data-testid="publish-site" onclick={() => onsite(menu.site!)}>{menu.site}</button>
      {:else}
        <p class="note" data-testid="publish-site-none">No live site address found. Invite client asks for it.</p>
      {/if}

      {#if menu.note}
        <p class="note" data-testid="publish-note">{menu.note}</p>
      {/if}
      {#if menu.items[Item.SignIn].gate === Gate.Open}
        <button type="button" class="primary big" data-testid="publish-signin" onclick={onsignin}>Sign in</button>
        <p class="note small">The editor works without signing in.</p>
      {/if}

      {#if publish.gate !== Gate.Hidden}
        <button type="button" class="primary big" data-testid="publish-changes" disabled={publish.gate === Gate.Locked} onclick={closing(onpublish)}>
          Publish changes{#if menu.pending > 0}<span class="count" data-testid="publish-count">{menu.pending}</span>{/if}
        </button>
        {#if publish.reason}<p class="note small" data-testid="publish-reason">{publish.reason}</p>{/if}
        {#if menu.registered}<ScheduleBox disabled={publish.gate === Gate.Locked} onschedule={(runAt) => (onschedule(runAt), (open = false))} />{/if}
      {/if}

      {#if menu.items[Item.Invite].gate === Gate.Open}
        <button type="button" class="secondary" data-testid="publish-invite" onclick={closing(oninvite)}>Invite client</button>
      {/if}
      {#if menu.items[Item.OpenStudio].gate === Gate.Open}
        <button type="button" class="secondary" data-testid="publish-studio" onclick={closing(onstudio)}>Open in Studio</button>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.publish-trigger) {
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

  :global(.publish-trigger:hover),
  :global(.publish-trigger[data-state='open']) {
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
    gap: 8px;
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

  .primary:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .count {
    min-width: 18px;
    padding: 0 6px;
    border-radius: var(--ui-radius-full);
    background: rgb(255 255 255 / 0.25);
    font-size: var(--ui-text-xs);
    line-height: 18px;
  }
</style>
