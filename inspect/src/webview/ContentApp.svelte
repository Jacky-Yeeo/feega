<script lang="ts">
  import { onMount } from 'svelte';
  import type { ContentState } from '../host/content/content-state';
  import { Input } from '../host/content/field-types';
  import { Slot, ToHost, ToView, type Pick } from '../messages';
  import ContentOverlay from './ContentOverlay.svelte';
  import ContentPanel from './ContentPanel.svelte';
  import { AREA_SLOT, TEAM_POLL_MS, sourceOf, type Outcome } from './content-view';
  import { fromHost, toHost } from './host';
  import { pageBridge } from './page-bridge';

  type Rect = Pick['rect'];

  const NOTICE_MS = 2600;
  const NOT_SHARED = 'Your agency has not shared this part of the page with you';
  const idle = () => undefined;

  let frame = $state<HTMLIFrameElement | null>(null);
  let url = $state<string | null>(null);
  let bridged = $state(false);
  let content = $state<ContentState | null>(null);
  let drafts = $state<Record<string, string>>({});
  let outcomes = $state<Record<string, Outcome>>({});
  let rects = $state<Record<string, Rect | null>>({});
  let active = $state<string | null>(null);
  let note = $state('');
  let notice = $state<string | null>(null);
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  const fields = $derived(content?.fields ?? []);

  const bridge = pageBridge(() => frame, {
    ready: () => (bridged = true),
    moved: idle,
    links: idle,
    scrolled: idle,
    tree: idle,
    palette: idle,
    settled: idle,
    text: idle,
    textEnded: idle,
    tracked: (slot, rect) => (rects[slot] = rect),
    focused: idle,
    zoomed: idle,
    mounted: idle,
    focusReady: idle,
    motion: idle
  });

  function tell(text: string) {
    notice = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice = null), NOTICE_MS);
  }

  function select(id: string) {
    active = id;
    notice = null;
    const at = fields.find((f) => f.id === id)?.at;
    bridge.track(Slot.Selected, at ? sourceOf(at) : null);
  }

  function reveal(id: string) {
    select(id);
    const target = document.querySelector<HTMLElement>(`[data-field="${id}"]`);
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    target?.querySelector<HTMLElement>('input,textarea,button')?.focus({ preventScroll: true });
  }

  function typing(id: string, value: string) {
    drafts[id] = value;
    const field = fields.find((f) => f.id === id);
    field && (field.input === Input.Line || field.input === Input.Area) && bridge.previewText(sourceOf(field.at), value);
  }

  const commit = (id: string, value: string) => toHost({ kind: ToHost.ContentSet, id, value });

  const send = () => toHost({ kind: ToHost.ContentSubmit, note });

  $effect(() => {
    if (!content?.team) {
      return;
    }
    const timer = setInterval(() => toHost({ kind: ToHost.Content }), TEAM_POLL_MS);

    return () => clearInterval(timer);
  });

  $effect(() => {
    if (!bridged) {
      return;
    }
    [...new Set(fields.map((f) => f.at))].forEach((at) => bridge.track(AREA_SLOT + at, sourceOf(at)));
  });

  onMount(() => {
    fromHost((m) => {
      if (m.kind === ToView.App) {
        url = m.url;
        toHost({ kind: ToHost.Content });
      }
      if (m.kind === ToView.ContentState) {
        content = m.state;
        m.state.fields.forEach((f) => f.id !== active && (drafts[f.id] = f.value));
        m.state.fields.forEach((f) => f.id === active && drafts[f.id] === undefined && (drafts[f.id] = f.value));
      }
      if (m.kind === ToView.ContentSaved && m.id) {
        outcomes[m.id] = m.ok ? { ok: true } : { ok: false, reason: m.reason ?? '' };
      }
      if (m.kind === ToView.ContentSaved && !m.id) {
        const text = m.ok ? m.note : m.reason;
        text && tell(text);
      }
    });
    toHost({ kind: ToHost.Ready });
  });
</script>

<div class="client" data-testid="content-app">
  <div class="stage">
    <div class="page">
      {#if url}<iframe bind:this={frame} src={url} title="Your site" data-testid="app-frame"></iframe>{/if}
      {#if bridged}
        <ContentOverlay {fields} {rects} {active} at={bridge.at} onreveal={reveal} onmiss={() => tell(NOT_SHARED)} />
      {/if}
      {#if notice}<div class="notice" role="status" data-testid="content-notice">{notice}</div>{/if}
    </div>
  </div>

  <ContentPanel {content} title="Edit your site" {drafts} {outcomes} {active} site={url ?? ''} {note} onfocus={select} ondraft={typing} oncommit={commit} onnote={(value) => (note = value)} onsend={send} onschedule={(runAt) => toHost({ kind: ToHost.ContentSchedule, runAt })} onundo={(commit) => toHost({ kind: ToHost.ContentUndo, commit })} />
</div>

<style>
  :global(body) {
    margin: 0;
    padding: 0;
  }

  .client {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    height: 100vh;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-family: var(--vscode-font-family, system-ui, sans-serif);
  }

  .stage {
    padding: 16px;
    background: var(--ui-backdrop);
    min-width: 0;
  }

  .page {
    position: relative;
    height: 100%;
    overflow: hidden;
    border-radius: var(--ui-radius-lg);
    background: #fff;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
  }

  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }

  .notice {
    position: absolute;
    bottom: 16px;
    left: 50%;
    padding: 8px 14px;
    transform: translateX(-50%);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-text);
    color: var(--vscode-editor-background, #fff);
    font-size: var(--ui-text-sm);
  }
</style>
