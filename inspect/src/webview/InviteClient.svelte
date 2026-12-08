<script lang="ts">
  import { onMount } from 'svelte';
  import { ToHost, ToView } from '../messages';
  import { Result, type Prepared, type StepReport } from '../host/invite/invite-types';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { fromHost, toHost } from './host';
  import { KEYS_COPY, NO_REPLY, PREPARE_LIMIT_MS, RESULT_MARK, STEP_LABEL, canSubmit, withStep } from './invite-view';

  type Props = { open: boolean; request?: { site: string; email: string } | null; onclose: () => void };

  let { open, request = null, onclose }: Props = $props();

  let prepared = $state<Prepared | null>(null);
  let problem = $state('');
  let steps = $state<StepReport[]>([]);
  let running = $state(false);
  let finished = $state(false);
  let studio = $state<string | null>(null);
  let email = $state('');
  let site = $state('');
  let uploadKeys = $state(false);

  const showing = $derived(running || finished);
  const failed = $derived(steps.some((one) => one.result === Result.Failed));

  function reset() {
    steps = [];
    running = false;
    finished = false;
    studio = null;
    prepared = null;
    problem = '';
    uploadKeys = false;
  }

  function ask() {
    reset();
    toHost({ kind: ToHost.InvitePrepare });
  }

  $effect(() => {
    if (open) {
      ask();
    }
  });

  $effect(() => {
    if (!open || prepared || problem) {
      return;
    }
    const timer = setTimeout(() => (problem = NO_REPLY), PREPARE_LIMIT_MS);

    return () => clearTimeout(timer);
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!prepared || !canSubmit({ email, site }, prepared)) {
      return;
    }
    running = true;
    toHost({ kind: ToHost.InviteRun, email: email.trim(), site: site.trim(), uploadKeys });
  }

  onMount(() => {
    fromHost((m) => {
      if (m.kind === ToView.InvitePrepared) {
        prepared = m.state;
        site = request?.site ?? m.state.site ?? '';
        email = request?.email ?? email;
        problem = m.problem ?? '';
        if (request && m.state && canSubmit({ email, site }, m.state)) {
          running = true;
          toHost({ kind: ToHost.InviteRun, email: email.trim(), site: site.trim(), uploadKeys: false });
        }
      }
      if (m.kind === ToView.InviteStep) {
        steps = withStep(steps, m.report);
      }
      if (m.kind === ToView.InviteDone) {
        studio = m.studio;
        running = false;
        finished = true;
      }
    });
  });
</script>

{#if open}
  <Dialog label="Invite client" testid="invite-dialog" size={DialogSize.Small} onescape={onclose} onclose={onclose}>
    <h2>Invite client</h2>
    {#if showing}
      <ol class="steps" data-testid="invite-steps">
        {#each steps as one (one.step)}
          <li data-step={one.step} data-result={one.result}>
            <strong>{STEP_LABEL[one.step]}</strong>
            <span class="mark">{RESULT_MARK[one.result]}</span>
            <p>{one.text}</p>
          </li>
        {/each}
        {#if running}<li class="running" role="status"><span class="spinner" aria-hidden="true"></span>Working</li>{/if}
      </ol>
      {#if finished && studio && !failed}
        <button type="button" class="go" data-testid="invite-open-studio" onclick={() => toHost({ kind: ToHost.External, url: studio! })}>Open in Studio</button>
      {/if}
      {#if finished}<button type="button" class="plain" data-testid="invite-close" onclick={onclose}>Close</button>{/if}
    {:else if prepared}
      <form onsubmit={submit} data-testid="invite-form">
        <p class="where">{prepared.repo ?? 'No GitHub remote'} · {prepared.branch}</p>
        <label>Client email<input type="email" required bind:value={email} data-testid="invite-email" /></label>
        <label>Site address<input type="url" required placeholder="https://client.com" bind:value={site} data-testid="invite-site" /></label>
        {#if prepared.keyNames.length}
          <label class="check"><input type="checkbox" bind:checked={uploadKeys} data-testid="invite-keys" /><span>Upload {prepared.keyNames.join(', ')} from your .env. {KEYS_COPY}</span></label>
        {/if}
        <button type="submit" class="go" data-testid="invite-submit" disabled={!canSubmit({ email, site }, prepared)}>Invite client</button>
      </form>
    {:else if problem}
      <p data-testid="invite-problem">{problem}</p>
      <button type="button" class="go" data-testid="invite-retry" onclick={ask}>Try again</button>
    {:else}
      <p class="loading" role="status" data-testid="invite-loading"><span class="spinner" aria-hidden="true"></span>Reading this project</p>
    {/if}
  </Dialog>
{/if}

<style>
  h2 {
    margin: 0 0 12px;
    font-size: var(--ui-text-md);
  }

  form,
  .steps {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  label {
    display: grid;
    gap: 4px;
    font-size: var(--ui-text-xs);
    color: var(--ui-text-2);
  }

  .check {
    grid-template-columns: auto 1fr;
    align-items: start;
  }

  input[type='email'],
  input[type='url'] {
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .where {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .steps li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 8px;
  }

  .steps p {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .mark {
    font-size: var(--ui-text-xs);
    color: var(--ui-text-3);
  }

  [data-result='done'] .mark {
    color: var(--ui-accent);
  }

  [data-result='failed'] .mark {
    color: #d63a3a;
  }

  .loading,
  .steps li.running {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
  }

  .spinner {
    flex: none;
    width: 14px;
    height: 14px;
    border: 2px solid var(--ui-divider);
    border-top-color: var(--ui-accent);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: 3s;
    }
  }

  .go {
    height: 30px;
    margin-top: 12px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .go:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .plain {
    margin-top: 8px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }
</style>
