<script lang="ts">
  import { _ } from 'svelte-i18n';
  import CloudOffer from './CloudOffer.svelte';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import { DASHBOARD_PATH } from '$lib/settings/paths';
  import type { Refusal } from '../client/account';
  import { BootView, ProblemKind, bootViewOf, elapsedOf, type Problem } from '../client/boot-view';
  import { tailOf, type DevExit } from '../client/dev-exit';
  import { CrashAction, crashScreenOf, type Explained } from '../client/crash-screen';
  import { frameworkIconPath } from '../../../../packages/desktop-ui/src/framework-logo';

  type Props = { repo: string; phase: string; failure: string; exit: DevExit | null; refused: Refusal | null; crash: Explained | null; onretry: () => void; log: () => string; problem?: Problem | null; onchoose?: (dir: string) => void };

  let { repo, phase, failure, exit, refused, crash, onretry, log, problem = null, onchoose = () => undefined }: Props = $props();

  const view = $derived(bootViewOf(phase));
  const name = $derived(repo.split('/').pop() ?? repo);
  const TICK_MS = 1000;

  let stepStart = $state(Date.now());
  let now = $state(stepStart);

  const elapsed = $derived(elapsedOf(now - stepStart));

  $effect(() => {
    phase;
    stepStart = Date.now();
    now = stepStart;
  });

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS);

    return () => clearInterval(timer);
  });

  const here = typeof location === 'undefined' ? '' : `${location.pathname}${location.search}`;
</script>

{#if problem?.offer}
  <CloudOffer title={problem.title} body={problem.cause} offer={problem.offer} />
{:else if problem}
  <AppHead title={problem.title} lead={repo} />
  <section class="fd-card" data-testid="boot-problem">
    <p class="cause">{problem.cause}</p>
    {#if problem.choices?.length}
      <ul class="choices" data-testid="app-choices">
        {#each problem.choices as choice (choice.dir)}
          {@const icon = frameworkIconPath(choice.framework)}
          <li>
            <button class="choice" type="button" onclick={() => onchoose(choice.dir || '.')} data-testid="app-choice">
              {#if icon}<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={icon} /></svg>{/if}
              <span>{choice.dir || '.'}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if problem.errorId}
      <p class="error-id" data-testid="boot-error-id">Error ID {problem.errorId}</p>
    {/if}
    <div class="actions">
      {#if problem.action?.kind === ProblemKind.Link}
        <a class="fd-pill primary" href={problem.action.href}>{problem.action.label}</a>
      {:else if problem.action?.kind === ProblemKind.Retry}
        <button class="fd-pill primary" type="button" disabled={problem.action.disabled} onclick={onretry} data-testid="boot-retry">{problem.action.label}</button>
      {/if}
      <a class="fd-pill" href={DASHBOARD_PATH}>{$_('app.cloud.boot.back')}</a>
    </div>
  </section>
{:else if view === BootView.Failed}
  <AppHead title={$_('app.cloud.boot.failedTitle')} lead={repo} />
  <section class="fd-card" data-testid="boot-failed">
    <p class="cause">{refused ? refused.error : failure}</p>
    {#if !refused}
      <pre data-testid="boot-failed-log">{tailOf(log())}</pre>
    {/if}
    <div class="actions">
      {#if refused?.connectUrl}
        <a class="fd-pill primary" href={refused.connectUrl} data-sveltekit-reload data-testid="boot-connect">{$_('app.cloud.boot.connect')}</a>
      {:else if refused}
        <a class="fd-pill primary" href={refused.installUrl} target="_blank" rel="noopener">{$_('app.cloud.boot.giveAccess')}</a>
      {:else}
        <a class="fd-pill primary" href={here} data-sveltekit-reload>{$_('app.cloud.boot.retry')}</a>
      {/if}
      <a class="fd-pill" href={DASHBOARD_PATH}>{$_('app.cloud.boot.back')}</a>
    </div>
    <details>
      <summary>{$_('app.cloud.boot.showLog')}</summary>
      <pre>{log()}</pre>
    </details>
  </section>
{:else if view === BootView.Crashed && crash}
  {@const screen = crashScreenOf(crash)}
  <AppHead title={screen.title} lead={repo} />
  <section class="fd-card" data-testid="boot-crashed">
    <p>{screen.body}</p>
    <div class="actions">
      {#each screen.actions as action (action.kind)}
        {#if action.kind === CrashAction.Retry}
          <button class="fd-pill" type="button" onclick={onretry}>{action.label}</button>
        {:else}
          <a class="fd-pill" class:primary={action.kind === CrashAction.Computer} href={action.url} target="_blank" rel="noopener">{action.label}</a>
        {/if}
      {/each}
      <a class="fd-pill" href={DASHBOARD_PATH}>{$_('app.cloud.boot.back')}</a>
    </div>
  </section>
{:else if view === BootView.Exited}
  <AppHead title={$_('app.cloud.boot.exitedTitle')} lead={`${repo} · ${$_('app.cloud.boot.exitCode', { values: { code: exit?.code ?? '' } })}`} />
  <section class="fd-card" data-testid="boot-exited">
    <pre>{exit?.tail ?? ''}</pre>
    <div class="actions">
      <a class="fd-pill primary" href={here} data-sveltekit-reload>{$_('app.cloud.boot.restart')}</a>
      <a class="fd-pill" href={DASHBOARD_PATH}>{$_('app.cloud.boot.back')}</a>
    </div>
  </section>
{:else}
  <section class="loader" data-testid="boot-starting">
    <FeegaMark size={28} />
    <p class="name">{name}</p>
    <div class="track" aria-hidden="true"></div>
    <p class="phase" data-testid="boot-phase" aria-live="polite">{phase}</p>
    <p class="elapsed" data-testid="boot-elapsed">{elapsed}</p>
  </section>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .loader {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    width: min(320px, 100%);
    margin: 0 auto;
    color: var(--sx-ink-2);
  }

  .name {
    margin: 0;
    color: #fff;
    font-size: 17px;
  }

  .cause {
    color: #fff;
  }

  .choices {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .choice {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 14px;
    border: 1px solid var(--sx-pill);
    border-radius: 12px;
    background: transparent;
    color: #fff;
    font-family: var(--sx-mono);
    font-size: var(--sx-fs-mono);
    text-align: left;
    cursor: pointer;
  }

  .choice svg {
    width: 18px;
    height: 18px;
    flex: none;
  }

  pre {
    max-height: 320px;
    margin: 0;
    overflow: auto;
    font-family: var(--sx-mono);
    font-size: 12px;
    color: var(--sx-ink-2);
    white-space: pre-wrap;
    word-break: break-word;
  }

  details {
    width: 100%;
    color: var(--sx-ink-3);
  }

  summary {
    cursor: pointer;
  }

  .track {
    position: relative;
    width: 100%;
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--sx-pill);
  }

  .track::after {
    position: absolute;
    inset: 0 auto 0 0;
    width: 30%;
    border-radius: inherit;
    background: var(--sx-accent);
    content: '';
    animation: slide 1.4s var(--fd-ease) infinite;
  }

  .phase {
    min-height: 1.5em;
    font-family: var(--sx-mono);
    font-size: var(--sx-fs-mono);
  }

  .elapsed,
  .error-id {
    margin: 0;
    font-family: var(--sx-mono);
    font-size: var(--sx-fs-mono);
    color: var(--sx-ink-3);
    font-variant-numeric: tabular-nums;
  }

  .fd-pill:disabled {
    opacity: 0.5;
    cursor: default;
  }

  @keyframes slide {
    from {
      transform: translateX(-100%);
    }

    to {
      transform: translateX(340%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .track::after {
      animation: none;
      width: 100%;
      opacity: 0.4;
    }
  }
</style>
