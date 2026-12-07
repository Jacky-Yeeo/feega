<script lang="ts">
  import { onMount } from 'svelte';
  import type { AppReport } from '$lib/cloud/client/sandbox-failure';
  import BootStatus from '$lib/cloud/ui/BootStatus.svelte';
  import { Action, Phase, backoffMs, bootOf, enterEditor, noticeOf, pollMsOf, problemOf, viewOf, type Reply, type View } from '$lib/cloud/client/sandbox-view';

  let { data } = $props();

  type Status = { state: string | null; sid: string | null; warnInMs: number | null; failedStage?: string | null; failedReason?: string | null; app?: AppReport };

  const TICK_MS = 1000;
  const post = (path: string, project: string = data.project, extra: Record<string, unknown> = {}) => fetch(`/api/cloud/sandbox/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project, ...extra }) });

  async function replyOf(response: Response): Promise<Reply> {
    const body = await response.json().catch(() => ({}));

    return { status: response.status, body: body && typeof body === 'object' ? body : {} };
  }

  let status = $state<Status>({ state: null, sid: null, warnInMs: null });
  let problem = $state<View | null>(null);
  let opening = $state(false);
  let notice = $state<string | null>(null);
  let failures = $state(0);
  let retryAt = $state(0);
  let now = $state(Date.now());

  const view = $derived(problem && !opening ? problem : viewOf({ state: status.state, warnInMs: status.warnInMs, member: data.member, opening, failure: { stage: status.failedStage ?? null, reason: status.failedReason ?? null }, app: status.app ?? null, sid: status.sid }));
  const waitMs = $derived(Math.max(0, retryAt - now));
  const boot = $derived(bootOf(view, waitMs));
  const toast = $derived(view.phase === Phase.Warning ? view : null);
  const EDITOR_LOADER = 'opening the editor';

  $effect(() => {
    enterEditor({ view, sid: status.sid, replace: (href) => location.replace(href) });
  });

  async function poll() {
    const response = await fetch(`/api/cloud/sandbox/status?project=${data.project}`).catch(() => null);
    if (!response) {
      return;
    }
    if (response.ok) {
      status = await response.json();
      return;
    }

    const found = problemOf(await replyOf(response), data.project, data.name);
    if (found && found.action !== Action.Retry) {
      problem = found;
    }
  }

  async function open() {
    opening = true;
    problem = null;
    const response = await post('open').catch(() => null);
    const reply = response ? await replyOf(response) : null;
    const found = problemOf(reply, data.project, data.name);
    problem = found;
    if (found?.action === Action.Retry) {
      retryAt = Date.now() + backoffMs(failures);
      failures += 1;
    }
    if (!found && reply) {
      failures = 0;
      notice = noticeOf(reply.body, data.name) ?? notice;
      const { state, sid } = reply.body as { state?: string | null; sid?: string | null };
      status = { ...status, state: state ?? status.state, sid: sid ?? status.sid };
    }
    opening = false;
    await poll();
  }

  async function choose(app: string) {
    const response = await post('app', data.project, { app }).catch(() => null);
    if (response?.ok) {
      status = { ...status, app: { state: 'starting', reason: null } };
    }
    await poll();
  }

  async function act(action: Action) {
    if (action === Action.Swap && view.swap) {
      await post('stop', view.swap.projectId);
      await open();
    }
    if (action === Action.Stay) {
      await post('stay');
    }
    if (action === Action.Wake || action === Action.Retry) {
      await open();
    }
    await poll();
  }

  onMount(() => {
    void poll().then(async () => {
      if (!problem && (status.state === null || status.state === 'stopped') && data.member) {
        await open();
      }
    });
    const ticker = setInterval(() => (now = Date.now()), TICK_MS);

    return () => clearInterval(ticker);
  });

  $effect(() => {
    const timer = setInterval(poll, pollMsOf(status.state));

    return () => clearInterval(timer);
  });
</script>

<svelte:head><title>{data.name} - Feega</title></svelte:head>

<BootStatus repo={data.name} phase={boot?.phase ?? EDITOR_LOADER} failure="" exit={null} refused={null} crash={null} problem={boot?.problem ?? null} onretry={() => act(view.action)} onchoose={choose} log={() => ''} />

{#if notice}
  <aside class="toast" role="status" data-testid="sandbox-swap-notice">
    <span>{notice}</span>
  </aside>
{/if}

{#if toast}
  <aside class="toast" role="alert" data-testid="sandbox-stay-toast">
    <span>{toast.message}</span>
    {#if toast.action === Action.Stay}
      <button class="fd-pill primary" type="button" disabled={opening} onclick={() => act(Action.Stay)} data-testid="sandbox-stay">Stay</button>
    {/if}
  </aside>
{/if}

<style>
  .toast {
    position: fixed;
    inset: auto 16px 16px;
    z-index: 30;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    max-width: 360px;
    margin: 0 auto;
    padding: 12px 16px;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 16px;
    background: rgb(30 30 30 / 0.92);
    color: #fff;
  }
</style>
