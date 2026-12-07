<script lang="ts">
  import { onDestroy } from 'svelte';
  import Camera from '@lucide/svelte/icons/camera';
  import Check from '@lucide/svelte/icons/check';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import FileText from '@lucide/svelte/icons/file-text';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Pause from '@lucide/svelte/icons/pause';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Play from '@lucide/svelte/icons/play';
  import Server from '@lucide/svelte/icons/server';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Terminal from '@lucide/svelte/icons/terminal';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Unplug from '@lucide/svelte/icons/unplug';
  import { markdown } from './ai-markdown';
  import { AgentView, CLAUDE_URL, MessageKind, PROMISE, timelineOf, CONFLICT_COPY, PROBLEMS, StepKind, StepStatus, STEP_VERB, clockOf, connectLink, promptWithProject, undoable, working, type AgentStep, type CloudAgent } from './cloud-agent';
  import { qrPath } from './qr';

  type Props = {
    agent: CloudAgent;
    phone: boolean;
    onundo: (id: string) => void;
    onpause: (on: boolean) => void;
    ondisconnect: () => void;
    onlocal: () => void;
    onreview: () => void;
    onfix: () => void;
  };

  const COPIED_MS = 1400;
  const STEP_ICONS = { [StepKind.Read]: FileText, [StepKind.Edit]: Pencil, [StepKind.Run]: Terminal, [StepKind.Server]: Server, [StepKind.Screenshot]: Camera };

  let { agent, phone, onundo, onpause, ondisconnect, onlocal, onreview, onfix }: Props = $props();

  let copied = $state<string | null>(null);
  let qrOpen = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const link = connectLink();
  const qr = qrPath(link);
  const busy = $derived(working(agent));
  const timeline = $derived(timelineOf(agent));

  async function copy(prompt: string) {
    await navigator.clipboard?.writeText(promptWithProject(prompt, agent.project));
    copied = prompt;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = null), COPIED_MS);
  }

  onDestroy(() => clearTimeout(timer));

  const labelOf = (step: AgentStep) => `${STEP_VERB[step.kind]} ${step.label}`;
</script>

{#snippet prompts()}
  {#if agent.prompts.length}
    <section class="prompts" data-testid="agent-prompts">
      <h3>Try asking</h3>
      {#each agent.prompts as prompt (prompt)}
        <div class="prompt">
          <span class="prompt-text">{prompt}</span>
          <button type="button" class="copy" class:done={copied === prompt} aria-label="Copy prompt" data-testid="agent-copy" onclick={() => copy(prompt)}>
            {#if copied === prompt}<Check size={12} />Copied{:else}Copy{/if}
          </button>
        </div>
      {/each}
    </section>
  {/if}
{/snippet}

<div class="agent" class:phone data-testid="agent-panel" data-view={agent.view}>
  {#if agent.view === AgentView.Setup}
    <section class="hero">
      <span class="mark"><Sparkles size={18} /></span>
      <h2>Let Claude edit this page</h2>
      <p class="why">Claude changes your code. Every step lands here, with undo.</p>
      <p class="promise" data-testid="agent-promise"><Check size={13} />{PROMISE}</p>
    </section>

    <div class="actions">
      <a class="cta" href={link} target="_blank" rel="noopener" data-testid="agent-connect">
        {phone ? 'Open in Claude' : 'Connect Claude.ai'}<ExternalLink size={13} />
      </a>
      {#if !phone}
        <button type="button" class="quiet" data-testid="agent-local" onclick={onlocal}><Unplug size={13} />Connect your local agent</button>
      {/if}
    </div>

    <section class="phone-connect" class:open={phone || qrOpen}>
      {#if !phone}
        <button type="button" class="quiet" aria-expanded={qrOpen} data-testid="agent-qr-toggle" onclick={() => (qrOpen = !qrOpen)}><Smartphone size={13} />Use your phone</button>
      {/if}
      <div class="qr-wrap">
        <div class="qr-inner">
          <div class="qr-card">
            <svg class="qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR code to connect Claude" data-testid="agent-qr"><path d={qr.path} /></svg>
            <p>{phone ? 'Or scan from another device' : 'Scan with your phone camera'}</p>
          </div>
        </div>
      </div>
    </section>

    {#if phone}
      <button type="button" class="quiet" data-testid="agent-local" onclick={onlocal}><Unplug size={13} />Connect your local agent</button>
    {/if}

    {@render prompts()}
  {:else}
    <header class="head">
      <span class="dot" class:busy class:warn={agent.problem !== null && !busy} aria-hidden="true"></span>
      <div class="title">
        <p class="name" data-testid="agent-status">{busy ? 'Claude is working' : 'Claude is connected'}</p>
        <p class="sub">{agent.connector}</p>
      </div>
      <button type="button" class="ghost" data-testid="agent-pause" onclick={() => onpause(!agent.paused)}>
        {#if agent.paused}<Play size={12} />Resume{:else}<Pause size={12} />Pause agent{/if}
      </button>
    </header>

    {#if agent.problem}
      {@const copy = PROBLEMS[agent.problem]}
      <div class="notice" role="status" data-testid="agent-problem" data-problem={agent.problem}>
        <p class="notice-title">{copy.title}</p>
        <p class="notice-hint">{copy.hint}</p>
        <button type="button" class="small" data-testid="agent-problem-action" onclick={() => (agent.paused ? onpause(false) : onfix())}>{copy.action}</button>
      </div>
    {/if}

    {#if timeline.length}
      <section class="run" data-testid="agent-run">
        <ol class="steps">
          {#each timeline as item, i ('message' in item ? item.message.id : item.step.id)}
            {#if 'message' in item}
              {@const message = item.message}
              <li class="bubble {message.kind}" style={`--i:${i}`} data-testid="agent-message" data-kind={message.kind}>
                <div class="md">{@html markdown(message.text)}</div>
                {#if message.kind === MessageKind.Question}<a class="reply" href={CLAUDE_URL} target="_blank" rel="noopener" data-testid="agent-reply">Reply in Claude<ExternalLink size={11} /></a>{/if}
              </li>
            {:else}
            {@const step = item.step}
            {@const Icon = STEP_ICONS[step.kind]}
            <li class="step" class:undone={step.status === StepStatus.Undone} style={`--i:${i}`} data-testid="agent-step" data-status={step.status}>
              <span class="glyph">
                {#if step.status === StepStatus.Running}<LoaderCircle size={13} class="spin" />{:else}<Icon size={13} />{/if}
              </span>
              <span class="label">{labelOf(step)}</span>
              {#if step.added !== undefined && step.status !== StepStatus.Undone}
                <span class="diff"><span class="add">+{step.added}</span><span class="del">−{step.removed ?? 0}</span></span>
              {/if}
              {#if undoable(step)}
                <button type="button" class="undo" aria-label={`Undo: ${labelOf(step)}`} data-testid="agent-undo" onclick={() => onundo(step.id)}><Undo2 size={13} /></button>
              {:else if step.status === StepStatus.Undone}
                <span class="tag">Undone</span>
              {:else if step.status === StepStatus.Failed}
                <span class="tag">Failed</span>
              {/if}
              <time class="time">{clockOf(step.at)}</time>
              {#if step.status === StepStatus.Changed}
                <div class="conflict" role="status" data-testid="agent-conflict">
                  <p class="notice-title">{CONFLICT_COPY.title}</p>
                  <p class="notice-hint">{CONFLICT_COPY.hint}</p>
                  <button type="button" class="small" data-testid="agent-review" onclick={onreview}>{CONFLICT_COPY.action}</button>
                </div>
              {/if}
            </li>
            {/if}
          {/each}
        </ol>
      </section>
    {:else}
      <a class="open" href={CLAUDE_URL} target="_blank" rel="noopener" data-testid="agent-open">Open Claude<ExternalLink size={12} /></a>
      {@render prompts()}
    {/if}

    <button type="button" class="quiet foot" data-testid="agent-disconnect" onclick={ondisconnect}>Disconnect</button>
  {/if}
</div>

<style>
  .agent {
    --agent-orange: #ff5100;
    --agent-blue: #0a84ff;
    --ease: cubic-bezier(0.16, 1, 0.3, 1);
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 20px 14px 16px;
    font-size: var(--ui-text-sm);
    color: var(--ui-text);
    min-height: 100%;
  }

  .agent.phone {
    gap: 22px;
    padding: 24px 16px 20px;
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  .hero {
    display: flex;
    flex-direction: column;
    gap: 6px;
    animation: rise 420ms var(--ease) both;
  }

  .mark {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    margin-bottom: 8px;
    border-radius: var(--ui-radius-lg);
    background: var(--agent-orange);
    color: #fff;
  }

  h2 {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  .why {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.45;
  }

  .promise {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    margin-top: 10px;
    padding: 6px 10px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--agent-orange) 10%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    line-height: 1.35;
  }

  .promise :global(svg) {
    flex: none;
    color: var(--agent-orange);
  }

  .bubble {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    width: fit-content;
    max-width: 92%;
    margin: 6px 0;
    padding: 9px 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: 12.5px;
    line-height: 1.45;
    animation: rise 340ms calc(var(--i) * 70ms) var(--ease) both;
  }

  .bubble.done {
    background: color-mix(in srgb, var(--agent-blue) 12%, transparent);
  }

  .bubble.question {
    background: color-mix(in srgb, var(--agent-orange) 10%, transparent);
  }

  .md :global(p) {
    margin: 0;
  }

  .md :global(p + p) {
    margin-top: 6px;
  }

  .md :global(code) {
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input-hover);
    font-size: 11.5px;
  }

  .md :global(ul) {
    margin: 4px 0 0;
    padding-left: 16px;
  }

  .reply {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--agent-orange);
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-decoration: none;
  }

  .reply:hover {
    text-decoration: underline;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    animation: rise 420ms 60ms var(--ease) both;
  }

  .cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 36px;
    border-radius: var(--ui-radius-md);
    background: var(--agent-orange);
    color: #fff;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    text-decoration: none;
    transition:
      transform 160ms var(--ease),
      filter 160ms;
  }

  .phone .cta {
    height: 44px;
    font-size: 14px;
  }

  .cta:hover {
    filter: brightness(1.08);
  }

  .cta:active {
    transform: scale(0.985);
  }

  .cta:focus-visible,
  button:focus-visible,
  .open:focus-visible {
    outline: 2px solid var(--agent-blue);
    outline-offset: 2px;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
    transition: color 120ms;
  }

  .phone .quiet {
    height: 40px;
  }

  .quiet:hover {
    color: var(--ui-text);
  }

  .phone-connect {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    margin-top: -8px;
    animation: rise 420ms 100ms var(--ease) both;
  }

  .phone-connect .quiet {
    align-self: center;
  }

  .qr-wrap {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows 320ms var(--ease);
  }

  .phone-connect.open .qr-wrap {
    grid-template-rows: 1fr;
  }

  .qr-inner {
    display: flex;
    justify-content: center;
    overflow: hidden;
    min-height: 0;
  }

  .qr-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: fit-content;
    margin: 6px auto 0;
    padding: 14px 14px 10px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    opacity: 0;
    transform: translateY(-4px);
    transition:
      opacity 240ms 60ms,
      transform 320ms var(--ease);
  }

  .phone-connect.open .qr-card {
    opacity: 1;
    transform: none;
  }

  .qr {
    width: 132px;
    height: 132px;
    padding: 0;
    border-radius: var(--ui-radius-md);
    background: #fff;
    fill: #111;
  }

  .qr-card p {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .prompts {
    display: flex;
    flex-direction: column;
    gap: 4px;
    animation: rise 420ms 140ms var(--ease) both;
  }

  h3 {
    margin-bottom: 4px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .prompt {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
    padding: 8px 8px 8px 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    transition: background 120ms;
  }

  .phone .prompt {
    min-height: 48px;
  }

  .prompt:hover {
    background: var(--ui-input-hover);
  }

  .prompt-text {
    flex: 1;
    min-width: 0;
    font-size: 12.5px;
    line-height: 1.35;
  }

  .copy {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
    transition:
      background 120ms,
      color 120ms;
  }

  .copy:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .copy.done {
    color: var(--agent-blue);
  }

  .head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .dot {
    position: relative;
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: var(--agent-blue);
    transition: background 240ms;
  }

  .dot.busy {
    background: var(--agent-orange);
  }

  .dot.warn {
    background: var(--agent-orange);
    opacity: 0.55;
  }

  .dot.busy::after {
    content: '';
    position: absolute;
    inset: -4px;
    border-radius: inherit;
    background: var(--agent-orange);
    opacity: 0;
    animation: ring 1.6s ease-out infinite;
  }

  .title {
    flex: 1;
    min-width: 0;
  }

  .name {
    font-size: var(--ui-text-md);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .sub {
    margin-top: 1px;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ghost,
  .small {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex: none;
    height: 26px;
    padding: 0 9px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
    transition: background 120ms;
  }

  .phone .ghost,
  .phone .small {
    height: 34px;
  }

  .ghost:hover,
  .small:hover {
    background: var(--ui-input-hover);
  }

  .notice,
  .conflict {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 12px;
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--agent-orange) 9%, transparent);
    animation: rise 320ms var(--ease) both;
  }

  .notice .small,
  .conflict .small {
    margin-top: 8px;
  }

  .notice-title {
    font-size: 12.5px;
    font-weight: 600;
  }

  .notice-hint {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.45;
  }

  .run {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .summary {
    font-size: 13px;
    line-height: 1.45;
    letter-spacing: -0.005em;
    animation: rise 360ms var(--ease) both;
  }

  .steps {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step {
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr) auto auto auto;
    align-items: center;
    column-gap: 6px;
    min-height: 32px;
    padding: 0 4px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text-2);
    animation: rise 340ms calc(var(--i) * 70ms) var(--ease) both;
    transition: background 120ms;
  }

  .phone .step {
    min-height: 40px;
  }

  .step:hover {
    background: var(--ui-input);
  }

  .step[data-status='running'] {
    color: var(--ui-text);
  }

  .glyph {
    display: grid;
    place-items: center;
    color: var(--ui-text-3);
  }

  .step[data-status='running'] .glyph {
    color: var(--agent-orange);
  }

  .step[data-status='done'] .glyph :global(svg) {
    animation: settle 260ms var(--ease);
  }

  .label {
    overflow: hidden;
    font-size: 12.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .step.undone .label {
    color: var(--ui-text-3);
    text-decoration: line-through;
    text-decoration-color: var(--ui-text-3);
  }

  .diff {
    display: inline-flex;
    gap: 5px;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  .add {
    color: var(--agent-blue);
  }

  .del {
    color: var(--agent-orange);
  }

  .undo,
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 22px;
    min-width: 22px;
    justify-content: center;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .undo {
    cursor: pointer;
    transition:
      background 120ms,
      color 120ms;
  }

  .undo:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .time {
    color: var(--ui-text-3);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .conflict {
    grid-column: 1 / -1;
    margin: 4px 0 8px;
  }

  .open {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    align-self: flex-start;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-decoration: none;
  }

  .open:hover {
    color: var(--ui-text);
  }

  .foot {
    align-self: flex-start;
    margin-top: auto;
  }

  .agent :global(.spin) {
    animation: spin 0.9s linear infinite;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }

  @keyframes settle {
    from {
      transform: scale(0.6);
    }
  }

  @keyframes ring {
    from {
      opacity: 0.45;
      transform: scale(0.6);
    }
    to {
      opacity: 0;
      transform: scale(1.8);
    }
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .agent *,
    .agent *::before,
    .agent *::after {
      animation-duration: 1ms !important;
      animation-delay: 0ms !important;
      transition-duration: 1ms !important;
    }
  }
</style>
