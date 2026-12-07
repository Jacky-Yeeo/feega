<script lang="ts">
  import { Popover } from 'bits-ui';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import type { VisitorRole } from '../../../packages/share-protocol/src/frame';
  import { avatarUrlOf, isGuest } from '../../../packages/share-protocol/src/visitor';
  import type { ShareVisibility } from '../host/share-port';
  import { AccountState, ShareState, ToView, type ViewMessage } from '../messages';
  import { PreviewAsk, PreviewState, TEAM_PATH, previewViewOf } from './client-preview-view';
  import CopyButton from './CopyButton.svelte';
  import PersonFace from './PersonFace.svelte';
  import ShareHero from './ShareHero.svelte';
  import ShareQr from './ShareQr.svelte';
  import { Head, LIVE_LINK_EXPLAINER, LIVE_LINK_NAME, ORG_NEEDS_PLAN, PopoverState, SignInLabel, ctaOf, expiryLabel, headOf, openedBy, otherRole, pitchOf, popoverOf, roleLabel, roleToggleLabel, statusOf, visibilityLabel } from './share-view';

  type ShareView = Extract<ViewMessage, { kind: ToView.Share }>;

  export type SharePopoverProps = {
    share: ShareView | null;
    account: AccountState;
    onshow: () => void;
    onstart: (name: string, visibility: ShareVisibility) => void;
    onstop: () => void;
    onkick: (userId: string) => void;
    onrole: (userId: string, role: VisitorRole) => void;
    onsignin: () => void;
    onopen: (url: string) => void;
    cloud: boolean;
    previewLocked: boolean;
    preview: Extract<ViewMessage, { kind: ToView.ClientPreview }> | null;
    onpreview: (days: number) => void;
    onrevoke: (id: string) => void;
  };

  let { share, account, onshow, onstart, onstop, onkick, onrole, onsignin, onopen, cloud, previewLocked, preview, onpreview, onrevoke }: SharePopoverProps = $props();

  const PREVIEW_DAYS = [1, 7, 30];
  const DEFAULT_DAYS = 7;

  let open = $state(false);

  export const reveal = () => {
    open = true;
    onshow();
  };
  let days = $state(DEFAULT_DAYS);
  let ask = $state(PreviewAsk.Idle);
  let name = $state('');
  let visibility = $state<ShareVisibility>('link');

  const view = $derived(popoverOf(share, account));
  const head = $derived(headOf(view.state));
  const pitch = $derived(pitchOf(view.state));
  const cta = $derived(ctaOf(view));
  const status = $derived(statusOf(share));
  const chosen = $derived<ShareVisibility>(share?.orgSharing ? visibility : 'link');
  const shown = $derived(previewViewOf(preview, ask));

  $effect(() => {
    if (share && !open) {
      name = share.name;
    }
  });

  function publish() {
    ask = PreviewAsk.Asked;
    onpreview(days);
  }

  function revoke(id: string) {
    ask = PreviewAsk.Idle;
    onrevoke(id);
  }
</script>

<Popover.Root bind:open onOpenChange={(next) => next && onshow()}>
  <Popover.Trigger class="review-trigger" title="Share this app" data-testid="share-button">Share</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="review-popover" align="end" sideOffset={8} data-testid="share-popover">
      {#if head === Head.Pitch}
        <ShareHero />
        <h3 class="pitch" data-testid="share-pitch-title">{pitch.title}</h3>
        <p class="note" data-testid="share-pitch-line">{pitch.line}</p>
      {:else if head === Head.Link}
        <div class="head">
          <h3>{LIVE_LINK_NAME}</h3>
          <span class="status on" data-testid="share-status">{status}</span>
        </div>
      {/if}

      {#if view.state === PopoverState.Unavailable}
        <p class="note" data-testid="share-unavailable">Sharing works from the Feega extension and from npx feega.</p>
      {:else if view.state === PopoverState.SignedOut}
        <button type="button" class="primary big" data-testid="share-signin" disabled={view.action !== SignInLabel.Idle} onclick={onsignin}>{cta}</button>
        <p class="note small" data-testid="share-signin-note">The editor works without signing in.</p>
      {:else if view.state === PopoverState.Upgrade && share}
        <button type="button" class="primary big" data-testid="share-upgrade" onclick={() => onopen(share.upgradeUrl)}>{cta}</button>
      {:else if view.state === PopoverState.Live && share}
        <div class="row field link">
          <input readonly value={share.url} aria-label="Share link" data-testid="share-link" onfocus={(e) => e.currentTarget.select()} />
          <button type="button" class="icon" aria-label="Open in a browser" title="Open in a browser" data-testid="share-open" onclick={() => share.url && onopen(share.url)}><ExternalLink size={13} /></button>
          <CopyButton text={share.url ?? ''} label="Copy link" testid="share-copy" />
        </div>
        {#if share.url}<ShareQr url={share.url} />{/if}
        <p class="note small" data-testid="share-kind">{LIVE_LINK_EXPLAINER}</p>
        <p class="note small" data-testid="share-opened-by">{openedBy(share.visibility)}</p>
        <dl>
          <dt>Who can open</dt><dd>{visibilityLabel(share.visibility)}</dd>
          <dt>Ends</dt><dd>{expiryLabel(share.expiresAt)}</dd>
        </dl>
        <h3 class="part">Who is here</h3>
        <ul class="people" data-testid="share-visitors">
          {#each share.visitors as person (person.userId)}
            <li><PersonFace name={person.name} image={avatarUrlOf(person.avatar)} /><span class="who">{person.name}{person.guest ? ' (guest)' : ''}</span><span class="role">{roleLabel(person.role)}</span>{#if !isGuest(person.userId)}<button type="button" class="text" data-testid="share-role" aria-label={`${roleToggleLabel(person.role)}: ${person.name}`} onclick={() => onrole(person.userId, otherRole(person.role))}>{roleToggleLabel(person.role)}</button>{/if}<button type="button" class="text" aria-label={`Remove ${person.name}`} onclick={() => onkick(person.userId)}>Remove</button></li>
          {:else}
            <li class="note">Nobody yet</li>
          {/each}
        </ul>
        {#if share.error}<p class="error">{share.error}</p>{/if}
        <button type="button" class="secondary danger" data-testid="share-stop" onclick={() => (onstop(), (open = false))}>Stop sharing</button>
      {:else if share}
        {#if share.notice}
          <p class="note small" data-testid="share-notice">Sharing puts your dev server on the internet for the people you invite: every page, asset and file it serves is visible to them. Members of your team who sign in can edit, everyone else can only view until you make them an editor, and with Only collaborators they must sign in and belong to your team. Nothing they do is stored on our servers, only a snapshot of the page when you stop.</p>
        {/if}
        {#if share.error}<p class="error" data-testid="share-error">{share.error}</p>{/if}
        <button type="button" class="primary big" data-testid="share-go" disabled={share.state === ShareState.Starting || !name.trim()} onclick={() => onstart(name.trim(), chosen)}>{share.notice && share.state !== ShareState.Starting ? 'I understand, share' : cta}</button>
        <details class="options" data-testid="share-options">
          <summary>Options</summary>
          <label class="field-label">Project name<input class="text-input" bind:value={name} data-testid="share-name" spellcheck="false" /></label>
          <fieldset class="visibility" data-testid="share-visibility">
            <legend>Who can open it</legend>
            <label class="choice"><input type="radio" name="visibility" value="link" bind:group={visibility} data-testid="share-visibility-link" /><span class="stack">{visibilityLabel('link')}<small>Signed-in visitors edit, guests only view.</small></span></label>
            <label class="choice" class:disabled={!share.orgSharing}><input type="radio" name="visibility" value="org" bind:group={visibility} disabled={!share.orgSharing} data-testid="share-visibility-org" /><span class="stack">{visibilityLabel('org')}<small>{#if share.orgSharing}Only members of your team.{:else}<a href={share.teamUrl} target="_blank" rel="noreferrer" data-testid="share-team-link">{ORG_NEEDS_PLAN}</a>{/if}</small></span></label>
          </fieldset>
        </details>
      {/if}

      {#if cloud}
        <h3 class="part">Client preview</h3>
        <p class="note">The built app only, view only, no sign-in. No source code.</p>
        {#if shown.state === PreviewState.Building}
          <p class="note" data-testid="client-preview-building">Building the app…</p>
        {:else if shown.state === PreviewState.Ready}
          <div class="row field">
            <code data-testid="client-preview-url">{shown.url}</code>
            <CopyButton text={shown.url} label="Copy link" />
          </div>
          {#each shown.notices as notice (notice)}
            <p class="note" data-testid="client-preview-notice">{notice}</p>
          {/each}
          <p class="note">Until {shown.until}. <button type="button" class="text" onclick={() => revoke(shown.id)}>Revoke</button></p>
        {:else if previewLocked}
          <div class="row">
            <select disabled aria-label="Link lasts"><option>{DEFAULT_DAYS} days</option></select>
            <button type="button" class="secondary grow" disabled data-testid="client-preview">Make client link</button>
          </div>
          <p class="note"><a href={TEAM_PATH} target="_blank" rel="noreferrer" data-testid="client-preview-team-link">{ORG_NEEDS_PLAN}</a></p>
        {:else}
          {#if shown.state === PreviewState.Failed}
            <p class="error" data-testid="client-preview-error">{shown.error}</p>
          {/if}
          <div class="row">
            <select bind:value={days} aria-label="Link lasts">
              {#each PREVIEW_DAYS as d (d)}
                <option value={d}>{d === 1 ? '1 day' : `${d} days`}</option>
              {/each}
            </select>
            <button type="button" class="secondary grow" data-testid="client-preview" onclick={publish}>Make client link</button>
          </div>
        {/if}
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.review-trigger) {
    height: 28px;
    flex: none;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  :global(.review-trigger:hover),
  :global(.review-trigger[data-state='open']) {
    background: color-mix(in srgb, var(--ui-accent) 85%, #fff);
  }

  :global(.review-popover) {
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 340px;
    max-height: calc(100vh - 80px);
    overflow-y: auto;
    padding: 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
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

  .part {
    margin-top: 6px;
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .note {
    color: var(--ui-text-2);
  }

  .error {
    color: #ff453a;
  }

  .pitch {
    font-size: 15px;
    letter-spacing: -0.02em;
  }

  .small {
    font-size: var(--ui-text-xs);
  }

  .big {
    height: 36px;
    font-size: var(--ui-text-sm);
  }

  .link {
    padding: 8px 8px 8px 10px;
  }

  .options summary {
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .options[open] summary {
    margin-bottom: 8px;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: 8px;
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

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .field {
    padding: 4px 6px 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .field input,
  code {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    outline: none;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    color: var(--ui-text);
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 16px;
    margin: 0;
  }

  dt {
    color: var(--ui-text-3);
  }

  dd {
    margin: 0;
  }

  .people {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .people li {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .who {
    flex: 1;
  }

  .role {
    color: var(--ui-text-2);
  }

  .field-label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .text-input {
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .visibility {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .visibility legend {
    margin-bottom: 6px;
    padding: 0;
    color: var(--ui-text-2);
  }

  .choice {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    cursor: pointer;
  }

  .choice.disabled {
    cursor: default;
    opacity: 0.7;
  }

  .choice small a,
  .note a {
    color: var(--ui-accent);
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  small {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  select,
  .primary,
  .secondary {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .primary {
    background: var(--ui-accent);
    color: #fff;
    font-weight: 500;
    cursor: pointer;
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .secondary {
    cursor: pointer;
  }

  .danger {
    color: #ff453a;
  }

  .grow {
    flex: 1;
  }

  .text {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
