<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import X from '@lucide/svelte/icons/x';
  import { onMount } from 'svelte';
  import { AccountState, AdapterState, AgentId, OnboardingOutcome, OnboardingStep, ToHost, type AdapterRow } from '../messages';
  import type { SupportItem } from '../support';
  import { AGENT_LOGOS } from './agent-logos';
  import { CLAUDE_CONNECTOR_LINK, CLAUDE_ROWS, LOCAL_EMPTY, LOCAL_LATER, FAQ_ANSWER, FAQ_QUESTION, MCP_COMMAND, MCP_DOCS_URL, SKILL_COMMAND, SKILL_DETAIL, SKILL_TITLE, PEERS, SLIDES, slidesShown } from './onboarding-slides';
  import { AUDIENCES, AUDIENCE_LABEL, OTHER_MAX_CHARS, Role, ROLES, ROLE_LABEL } from '../../../src/lib/onboarding/profile';
  import { ROLE_LABEL as ORG_ROLE_LABEL } from '../../../src/lib/org-roles';
  import type { InviteResult, ProfileView } from '../host/onboarding-profile';
  import { SNACKBAR_TEXT, copyFeedback, type Feedback } from './onboarding-copy';
  import Pixel from '@feega/pixel-icons/Pixel.svelte';
  import { Detection, overviewOf } from './onboarding-agents';
  import type { AcpAgent } from '../host/ai/acp-agents';
  import SupportList from './SupportList.svelte';

  let { start = OnboardingStep.Welcome, account, profile = null, invited = null, support, agents, local, adapters, onaccount, onprofile = () => {}, onskipprofile = () => {}, oninvite = () => {}, onsupport, oncopy, onlink, onstep, ondone }: { start?: OnboardingStep; account: { state: AccountState; email?: string }; profile?: ProfileView | null; invited?: InviteResult[] | null; onprofile?: (answer: { role: string; audience: string; other?: string }) => void; onskipprofile?: () => void; oninvite?: (invite: { emails: string; role: string }) => void; support: SupportItem[]; agents: AgentId[]; local: AcpAgent[]; adapters: AdapterRow[]; onaccount: (kind: ToHost.SignIn | ToHost.CancelSignIn) => void; onsupport: (item: SupportItem) => void; oncopy: (text: string) => void; onlink: (url: string) => void; onstep: (step: OnboardingStep) => void; ondone: (outcome: OnboardingOutcome) => void } = $props();

  const STATUS: Record<AdapterState, string> = { [AdapterState.Installing]: 'Downloading…', [AdapterState.Ready]: 'Ready', [AdapterState.Failed]: 'Could not download' };

  const MCP_KEY = 'mcp';
  const SKILL_KEY = 'skill';

  let asked = $state(false);
  let role = $state('');
  let audience = $state('');
  let other = $state('');
  let emails = $state('');
  let inviteRole = $state('');

  $effect(() => {
    if (profile?.pending) {
      asked = true;
    }
  });

  const slides = $derived(slidesShown(asked));
  let index = $state(SLIDES.findIndex((slide) => slide.step === start));
  let feedback = $state<Feedback>({ copied: null, snackbar: false });
  let faqOpen = $state(false);
  const feel = copyFeedback((next) => (feedback = next));

  function copy(key: string, text: string) {
    oncopy(text);
    feel(key);
  }

  let dialog = $state<HTMLDivElement | null>(null);

  const slide = $derived(slides[index]);
  const last = $derived(index === slides.length - 1);
  const overview = $derived(overviewOf(local));
  const listing = $derived(slide.step === OnboardingStep.LocalAgents);
  const connecting = $derived(slide.step === OnboardingStep.Agents);
  const signing = $derived(slide.step === OnboardingStep.SignIn);
  const together = $derived(slide.step === OnboardingStep.LiveShare);
  const asking = $derived(slide.step === OnboardingStep.Profile);
  const inviting = $derived(slide.step === OnboardingStep.Team);
  const roleChoices = $derived(profile?.roles ?? []);
  const ready = $derived(Boolean(role && audience));

  function answer() {
    onprofile({ role, audience, other: role === Role.Other ? other : undefined });
    index += 1;
  }

  function skipQuestions() {
    onskipprofile();
    index += 1;
  }

  function focusables() {
    return [...(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
  }

  function trap(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      ondone(OnboardingOutcome.Skipped);
      return;
    }
    if (e.key !== 'Tab') {
      return;
    }
    const items = focusables();
    const first = items[0];
    const end = items[items.length - 1];
    if (!dialog?.contains(document.activeElement)) {
      e.preventDefault();
      first?.focus();
      return;
    }
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end?.focus();
    }
    if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first?.focus();
    }
  }

  $effect(() => onstep(slide.step));

  onMount(() => dialog?.querySelector<HTMLElement>('[data-primary]')?.focus());
</script>

<svelte:window onkeydown={trap} />

<div class="scrim" role="presentation" data-testid="onboarding">
  <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="onb-title" aria-describedby="onb-body" tabindex="-1" bind:this={dialog}>
    <button type="button" class="close" aria-label="Close" title="Close" data-testid="onboarding-close" onclick={() => ondone(OnboardingOutcome.Skipped)}><X size={14} /></button>

    <div class="body">
      <div class="hero" data-testid="onboarding-icon">
        <Pixel icon={slide.icon} size={6} />
        {#if together}
          {#each PEERS as peer (peer.name)}
            <span class="peer {peer.side}" data-testid="onboarding-peer" aria-hidden="true">
              <svg viewBox="0 0 16 16"><path d="M2 1.5 13.5 7 8 8.3 5.8 14z" /></svg>
              <span class="tag">{peer.name}</span>
            </span>
          {/each}
        {/if}
      </div>
      <h2 id="onb-title">{slide.title}</h2>
      <p id="onb-body">{slide.body}</p>
      {#if slide.more}<p class="more">{slide.more}</p>{/if}

      {#if listing}
        {#if overview.none}<p class="more" data-testid="onboarding-local-empty">{LOCAL_EMPTY}</p>{/if}
        <ul class="local" data-testid="onboarding-local">
          {#each overview.rows as row (row.id)}
            <li class="local-row" class:off={row.state === Detection.NotFound} data-testid="onboarding-local-{row.id}" data-state={row.state}>
              {#if row.mark.logo}
                <svg class="glyph" width="14" height="14" viewBox={row.mark.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={row.mark.logo.path} /></svg>
              {:else}
                <span class="glyph initial" aria-hidden="true">{row.mark.initial}</span>
              {/if}
              <span class="local-name">{row.label}</span>
              <span class="local-state">{row.state === Detection.Detected ? 'detected' : 'not found'}</span>
            </li>
          {/each}
        </ul>
        <p class="more">{LOCAL_LATER}</p>
      {/if}

      {#if connecting}
        <ul class="agents" data-testid="onboarding-agents">
          {#each Object.values(AgentId) as id (id)}
            {@const found = agents.includes(id)}
            <li class="agent" class:muted={!found} data-testid="onboarding-agent-{id}" data-found={found} title={AGENT_LOGOS[id].label} aria-label={AGENT_LOGOS[id].label}>
              <svg viewBox={AGENT_LOGOS[id].viewBox} width="28" height="28" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d={AGENT_LOGOS[id].path} /></svg>
              {#if found}<span class="badge"><Check size={8} strokeWidth={3} /></span>{/if}
            </li>
          {/each}
        </ul>
        <ul class="ways">
          {#each adapters as row (row.agent)}
            <li data-testid="onboarding-adapter-{row.agent}" data-state={row.state}>
              <span class="text"><span class="label">Feega downloads the {row.label} connector from npm</span><span class="detail">{STATUS[row.state]}{row.reason ? `: ${row.reason}` : ''}</span></span>
            </li>
          {/each}
          <li>
            <span class="text"><span class="label">{SKILL_TITLE}</span><span class="detail">{SKILL_DETAIL}</span></span>
            <span class="actions">
              <button type="button" class="action" class:copied={feedback.copied === SKILL_KEY} data-testid="onboarding-skill-copy" onclick={() => copy(SKILL_KEY, SKILL_COMMAND)}>
                {#if feedback.copied === SKILL_KEY}<Check size={12} strokeWidth={3} />Copied{:else}Copy command{/if}
              </button>
            </span>
          </li>
          <li>
            <span class="text"><span class="label">Claude.ai</span><span class="detail">Add Feega as a connector</span></span>
            <span class="actions">
              <button type="button" class="action" data-testid="onboarding-claude-ai" onclick={() => onlink(CLAUDE_CONNECTOR_LINK)}>Add to Claude.ai</button>
            </span>
          </li>
          {#each CLAUDE_ROWS as row (row.key)}
            <li data-testid="onboarding-{row.key}">
              <span class="text"><span class="label">{row.label}</span><span class="detail">{row.detail}</span></span>
              <span class="actions">
                <button type="button" class="action" class:copied={feedback.copied === row.key} data-testid="onboarding-{row.key}-copy" onclick={() => copy(row.key, row.text)}>
                  {#if feedback.copied === row.key}<Check size={12} strokeWidth={3} />Copied{:else}Copy{/if}
                </button>
              </span>
            </li>
          {/each}
          <li>
            <span class="text"><span class="label">MCP</span><span class="detail">Your agent reads your selection</span></span>
            <span class="actions">
              <button type="button" class="ghost" data-testid="onboarding-mcp-docs" onclick={() => onlink(MCP_DOCS_URL)}>docs</button>
              <button type="button" class="action" data-testid="onboarding-mcp-copy" class:copied={feedback.copied === MCP_KEY} onclick={() => copy(MCP_KEY, MCP_COMMAND)}>
                {#if feedback.copied === MCP_KEY}<Check size={12} strokeWidth={3} />Copied{:else}Copy setup{/if}
              </button>
            </span>
          </li>
        </ul>
        <div class="faq" class:open={faqOpen}>
          <button type="button" class="question" data-testid="onboarding-faq" aria-expanded={faqOpen} onclick={() => (faqOpen = !faqOpen)}>
            <span>{FAQ_QUESTION}</span><ChevronDown size={14} />
          </button>
          <div class="answer"><p>{FAQ_ANSWER}</p></div>
        </div>
      {/if}

      {#if signing}
        <div class="account">
          {#if account.state === AccountState.SignedIn}
            <p class="signed" data-testid="onboarding-email">Signed in as {account.email}</p>
          {:else if account.state === AccountState.Waiting}
            <button type="button" class="primary" data-primary disabled>Waiting for the browser…</button>
            <button type="button" class="ghost" data-testid="onboarding-cancel" onclick={() => onaccount(ToHost.CancelSignIn)}>cancel</button>
          {:else}
            <button type="button" class="primary" data-primary data-testid="onboarding-sign-in" onclick={() => onaccount(ToHost.SignIn)}>Sign in to Feega</button>
            <button type="button" class="ghost" data-testid="onboarding-sign-in-later" onclick={() => (index += 1)}>maybe later</button>
            {#if account.state === AccountState.Cancelled}<p class="hint">Sign-in cancelled or timed out.</p>{/if}
          {/if}
        </div>
      {/if}

      {#if asking}
        <div class="ask" data-testid="onboarding-profile">
          <p class="question">What do you do?</p>
          <div class="cards">
            {#each ROLES as option (option)}
              <button type="button" class="choice" class:on={role === option} data-testid="onboarding-role-{option}" aria-pressed={role === option} onclick={() => (role = option)}>{ROLE_LABEL[option]}</button>
            {/each}
          </div>
          {#if role === Role.Other}
            <input class="field" maxlength={OTHER_MAX_CHARS} placeholder="What do you do? (optional)" bind:value={other} />
          {/if}
          <p class="question">Who do you build for?</p>
          <div class="cards">
            {#each AUDIENCES as option (option)}
              <button type="button" class="choice" class:on={audience === option} data-testid="onboarding-audience-{option}" aria-pressed={audience === option} onclick={() => (audience = option)}>
                {AUDIENCE_LABEL[option].title}<span class="sub">{AUDIENCE_LABEL[option].hint}</span>
              </button>
            {/each}
          </div>
          <button type="button" class="primary" data-primary data-testid="onboarding-profile-continue" disabled={!ready} onclick={answer}>Continue</button>
          <button type="button" class="ghost" data-testid="onboarding-profile-skip" onclick={skipQuestions}>skip</button>
        </div>
      {/if}

      {#if inviting}
        <div class="ask" data-testid="onboarding-team">
          {#if profile}
            <div class="start" data-testid="onboarding-start" data-kind={profile.start.kind}>
              <strong>{profile.start.title}</strong>
              <span>{profile.start.body}</span>
              <span class="start-links">
                {#each profile.start.links as link (link.href)}
                  <button type="button" class="link" onclick={() => onlink(link.href)}>{link.label}</button>
                {/each}
              </span>
            </div>
          {/if}
          {#if profile?.canInvite}
            <textarea class="field" rows="3" placeholder="ada@example.com, grace@example.com" data-testid="onboarding-emails" bind:value={emails}></textarea>
            {#if roleChoices.length > 1}
              <div class="cards">
                {#each roleChoices as option (option)}
                  <button type="button" class="choice" class:on={(inviteRole || roleChoices[0]) === option} aria-pressed={(inviteRole || roleChoices[0]) === option} onclick={() => (inviteRole = option)}>{ORG_ROLE_LABEL[option]}</button>
                {/each}
              </div>
            {/if}
            {#each invited ?? [] as result (result.email)}
              <p class="hint" class:bad={!result.ok}>{result.email}: {result.ok ? 'invited' : (result.message ?? 'not invited')}</p>
            {/each}
            <button type="button" class="primary" data-primary data-testid="onboarding-invite" disabled={!emails.trim()} onclick={() => oninvite({ emails, role: inviteRole || roleChoices[0] })}>Send invites</button>
          {/if}
        </div>
      {/if}

      {#if last}
        <div class="account">
          <SupportList done={support} onact={onsupport} />
          <button type="button" class="primary" data-primary data-testid="onboarding-finish" onclick={() => ondone(OnboardingOutcome.Finished)}>Start designing</button>
        </div>
      {/if}
    </div>

    <footer>
      <button type="button" class="ghost" data-testid="onboarding-skip" onclick={() => ondone(OnboardingOutcome.Skipped)}>skip</button>
      <div class="dots" aria-hidden="true">
        {#each slides as _, at (at)}<span class="dot" class:on={at === index}></span>{/each}
      </div>
      <div class="steps">
        <button type="button" class="ghost" data-testid="onboarding-back" disabled={index === 0} onclick={() => (index -= 1)}>back</button>
        {#if !last}
          <button type="button" class="ghost next" data-testid="onboarding-next" onclick={() => (index += 1)} data-primary>next</button>
        {/if}
      </div>
    </footer>
  </div>
  {#if feedback.snackbar}<div class="snackbar" role="status" data-testid="onboarding-snackbar">{SNACKBAR_TEXT}</div>{/if}
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--ui-space-2);
    background: rgb(0 0 0 / 0.5);
  }

  .dialog {
    position: relative;
    display: flex;
    flex-direction: column;
    width: min(360px, 100%);
    max-height: 100%;
    overflow-y: auto;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 16px 48px rgb(0 0 0 / 0.4);
    outline: none;
  }

  .close {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 32px 24px 16px;
    text-align: center;
  }

  .hero {
    position: relative;
    display: flex;
    justify-content: center;
    margin-bottom: 8px;
  }

  .peer {
    position: absolute;
    top: 50%;
    display: flex;
    align-items: flex-start;
    gap: 2px;
    pointer-events: none;
  }

  .peer svg {
    width: 16px;
    height: 16px;
    fill: var(--peer);
    stroke: #fff;
    stroke-width: 1;
  }

  .tag {
    margin-top: 12px;
    padding: 2px 6px;
    border-radius: 6px;
    background: var(--peer);
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.3;
  }

  .peer.left {
    flex-direction: row-reverse;
    --peer: var(--ui-orange, #ff5a00);
    right: calc(50% + 48px);
    animation: drift-left 3.2s cubic-bezier(0.65, 0, 0.35, 1) infinite alternate;
  }

  .peer.right {
    --peer: var(--ui-accent, #0a5cff);
    left: calc(50% + 40px);
    animation: drift-right 2.7s cubic-bezier(0.65, 0, 0.35, 1) infinite alternate;
  }

  .peer.left svg {
    transform: scaleX(-1);
  }

  @keyframes drift-left {
    0% { transform: translate(-18px, -30px); }
    45% { transform: translate(6px, -6px); }
    100% { transform: translate(-4px, 14px); }
  }

  @keyframes drift-right {
    0% { transform: translate(14px, 8px); }
    55% { transform: translate(-6px, -24px); }
    100% { transform: translate(20px, -10px); }
  }

  @media (prefers-reduced-motion: reduce) {
    .peer { animation: none; }
  }

  h2 {
    margin: 0;
    color: var(--ui-text);
    font-size: 18px;
    font-weight: 600;
    letter-spacing: -0.04em;
  }

  p {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
    text-wrap: balance;
  }

  .more {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .local {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 200px;
    margin: 12px 0 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
    text-align: left;
  }

  .local-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    padding: 0 8px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  .local-row.off {
    color: var(--ui-text-3);
  }

  .local-name {
    flex: 1;
  }

  .local-state {
    color: var(--ui-text-3);
  }

  .local-row:not(.off) .local-state {
    color: #30d158;
  }

  .glyph {
    flex: none;
  }

  .initial {
    display: inline-grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 9px;
    font-weight: 600;
  }

  .agents {
    display: flex;
    justify-content: center;
    gap: 16px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }

  .agent {
    position: relative;
    display: flex;
    color: var(--ui-text);
  }

  .agent.muted {
    opacity: 0.3;
  }

  .badge {
    position: absolute;
    right: -4px;
    bottom: -4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 12px;
    height: 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .ways {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--ui-text-xs);
    text-align: left;
  }

  .ways li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
  }

  .label {
    color: var(--ui-text);
    font-weight: 600;
    white-space: nowrap;
  }

  .text {
    display: flex;
    flex-direction: column;
  }

  .detail {
    color: var(--ui-text-3);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    white-space: nowrap;
  }

  .action {
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    transition: background 150ms ease, color 150ms ease;
  }

  .action:hover {
    filter: brightness(1.15);
  }

  .action.copied {
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .faq {
    margin-top: 8px;
    text-align: left;
  }

  .question {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-align: left;
    cursor: pointer;
  }

  .question:hover {
    color: var(--ui-text);
  }

  .question :global(svg) {
    flex: none;
    transition: transform 200ms ease;
  }

  .faq.open .question :global(svg) {
    transform: rotate(180deg);
  }

  .answer {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows 200ms ease;
  }

  .faq.open .answer {
    grid-template-rows: 1fr;
  }

  .answer p {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-wrap: pretty;
  }

  .snackbar {
    position: absolute;
    bottom: var(--ui-space-2);
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 12px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    animation: snack-in 200ms ease both;
  }

  @keyframes snack-in {
    from {
      opacity: 0;
      transform: translate(-50%, 8px);
    }
  }

  .ask {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin-top: 12px;
  }
  .question {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--vscode-descriptionForeground, #9a9a9a);
    text-align: left;
  }
  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  .choice {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 40px;
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--vscode-input-background, #2a2a2a);
    color: inherit;
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }
  .choice:hover {
    background: var(--vscode-list-hoverBackground, #333);
  }
  .choice.on {
    box-shadow: inset 0 0 0 2px var(--vscode-focusBorder, #ff5100);
  }
  .sub {
    font-size: 11px;
    opacity: 0.6;
  }
  .field {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--vscode-input-background, #2a2a2a);
    color: inherit;
    font: inherit;
    font-size: 13px;
    resize: vertical;
  }
  .start {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px;
    border-radius: 8px;
    background: var(--vscode-input-background, #2a2a2a);
    font-size: 12px;
    text-align: left;
  }
  .start-links {
    display: flex;
    gap: 12px;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--vscode-textLink-foreground, #ff8a3d);
    font: inherit;
    cursor: pointer;
  }
  .hint.bad {
    color: var(--vscode-errorForeground, #e5484d);
  }
  .account {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-top: 12px;
  }

  .account :global(.support) {
    width: 100%;
    margin-bottom: 12px;
  }

  .signed {
    color: var(--ui-text);
  }

  .hint {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .primary {
    width: 100%;
    height: 30px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .primary:hover:not(:disabled) {
    filter: brightness(1.1);
  }

  .primary:disabled {
    opacity: 0.7;
    cursor: default;
  }

  .ghost {
    height: 26px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .ghost:hover:not(:disabled),
  .ghost:focus-visible {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .ghost:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .next:not(:disabled) {
    color: var(--ui-text);
    font-weight: 500;
  }

  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px 12px;
  }

  .dots {
    display: flex;
    gap: 6px;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
  }

  .dot.on {
    background: var(--ui-text);
  }

  .steps {
    display: flex;
    gap: 2px;
  }
</style>
