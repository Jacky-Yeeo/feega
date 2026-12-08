<script lang="ts">
  import { tick } from 'svelte';
  import { Popover } from 'bits-ui';
  import { Gate, INTRO, Item, STUDIO_LABEL, StudioState, canHandoff, canInvite, parseEmails, submitLabel, type Handoff, type Menu } from './handoff-menu';

  export type HandoffMenuProps = {
    menu: Menu;
    onshow: () => void;
    onsignin: () => void;
    oninvite: (handoff: Handoff) => void;
    onstudio: () => void;
  };

  let { menu, onshow, onsignin, oninvite, onstudio }: HandoffMenuProps = $props();

  let open = $state(false);
  let typed = $state<string | null>(null);
  let emails = $state('');
  let upload = $state(true);
  let siteInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);

  const site = $derived(typed ?? menu.site ?? '');
  const ready = $derived(menu.items[Item.Invite] === Gate.Open);
  const target = $derived({ site: ready ? (menu.site ?? '') : site, emails });
  const invalid = $derived(parseEmails(emails).invalid);

  async function focusFirstEmpty(event: Event) {
    event.preventDefault();
    await tick();
    const first = siteInput && !site.trim() ? siteInput : emailInput;
    first?.focus();
  }

  function send(handoff: Handoff) {
    oninvite(handoff);
    emails = '';
    open = false;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!canHandoff(target)) {
      return;
    }
    send({ site: target.site.trim(), emails, uploadKeys: upload && menu.keyNames.length > 0 });
  }

  function invite(event: SubmitEvent) {
    event.preventDefault();
    if (!canInvite(target)) {
      return;
    }
    send({ site: target.site.trim(), emails, uploadKeys: false });
  }
</script>

<Popover.Root bind:open onOpenChange={(next) => next && onshow()}>
  <Popover.Trigger class="handoff-trigger" title="Hand off the client version of this site" data-testid="handoff-button">Handoff</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover" align="end" sideOffset={8} onOpenAutoFocus={focusFirstEmpty} data-testid="handoff-popover">
      <div class="head">
        <h3>Handoff</h3>
        <span class="status" class:on={menu.studio === StudioState.Ready} data-testid="handoff-studio-state">{STUDIO_LABEL[menu.studio]}</span>
      </div>
      <p class="note" data-testid="handoff-intro">{INTRO}</p>
      {#if menu.note}
        <p class="lead" data-testid="handoff-note">{menu.note}</p>
      {/if}

      {#if menu.items[Item.SignIn] === Gate.Open}
        <button type="button" class="primary" data-testid="handoff-signin" onclick={onsignin}>Sign in</button>
      {/if}

      {#if menu.items[Item.Setup] === Gate.Open}
        <form onsubmit={submit} data-testid="handoff-form">
          <label>
            Live site address
            <input type="text" inputmode="url" placeholder="yoursite.com" value={site} oninput={(event) => (typed = event.currentTarget.value)} bind:this={siteInput} data-testid="handoff-site" />
            <span class="help" data-testid="handoff-site-help">{menu.site ? 'Where this site is published.' : "We couldn't find it in your project. Paste the public URL."}</span>
          </label>
          <label>
            Client emails (optional)
            <input type="text" placeholder="name@client.com, other@client.com" bind:value={emails} bind:this={emailInput} data-testid="handoff-email" />
            {#if invalid.length}<span class="help bad" data-testid="handoff-email-invalid">Not an email: {invalid.join(', ')}</span>{/if}
          </label>
          {#if menu.keyNames.length}
            <label class="check"><input type="checkbox" bind:checked={upload} data-testid="handoff-keys" /><span>Upload {menu.keyNames.join(', ')} from .env, encrypted. Your client never sees them.</span></label>
          {/if}
          <button type="submit" class="primary" disabled={!canHandoff(target)} data-testid="handoff-setup">{submitLabel(emails)}</button>
          <p class="foot">Feega adds one line to your site and uses your team's GitHub. Your client gets an email to sign in.</p>
        </form>
      {/if}

      {#if menu.items[Item.Recheck] === Gate.Open}
        <button type="button" class="secondary" data-testid="handoff-recheck" onclick={onshow}>Check again</button>
      {/if}

      {#if menu.items[Item.Rerun] === Gate.Open && menu.site}
        <button type="button" class="secondary" data-testid="handoff-rerun" onclick={() => send({ site: menu.site ?? '', emails: '', uploadKeys: false })}>Run setup again</button>
      {/if}

      {#if menu.items[Item.OpenStudio] === Gate.Open}
        <button type="button" class="secondary" data-testid="handoff-studio" onclick={() => { onstudio(); open = false; }}>Open in Studio</button>
      {/if}

      {#if ready}
        <form onsubmit={invite} data-testid="handoff-invite-form">
          <label>
            Invite someone else
            <input type="text" placeholder="name@client.com, other@client.com" bind:value={emails} bind:this={emailInput} data-testid="handoff-email" />
            {#if invalid.length}<span class="help bad" data-testid="handoff-email-invalid">Not an email: {invalid.join(', ')}</span>{/if}
          </label>
          <button type="submit" class="secondary" disabled={!canInvite(target)} data-testid="handoff-invite">Send invite</button>
        </form>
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

  .lead {
    font-weight: 500;
  }

  form {
    display: grid;
    gap: 10px;
  }

  label {
    display: grid;
    gap: 4px;
    font-size: var(--ui-text-xs);
    font-weight: 500;
    color: var(--ui-text-2);
  }

  input {
    height: 30px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .help,
  .foot {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 400;
    line-height: 1.4;
  }

  .help.bad {
    color: #ff453a;
  }

  .check {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-weight: 400;
  }

  .check input {
    height: auto;
    margin-top: 2px;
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

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .secondary {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
