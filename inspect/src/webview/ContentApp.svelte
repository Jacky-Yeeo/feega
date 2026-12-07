<script lang="ts">
  import { onMount } from 'svelte';
  import Send from '@lucide/svelte/icons/send';
  import type { ContentState } from '../host/content/content-state';
  import { Slot, ToHost, ToView, type Pick } from '../messages';
  import ChangedList from './ChangedList.svelte';
  import ContentField from './ContentField.svelte';
  import { SendState, fieldsAt, groupsOf, sendState, sourceOf, type Outcome } from './content-view';
  import { fromHost, toHost } from './host';
  import { pageBridge, sourceText } from './page-bridge';

  type Rect = Pick['rect'];

  const AREA = 'area:';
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
  let hovered = $state<string | null>(null);
  let note = $state('');
  let notice = $state<string | null>(null);
  let measuring = false;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  const fields = $derived(content?.fields ?? []);
  const groups = $derived(groupsOf(fields));
  const areas = $derived([...new Set(fields.map((f) => f.at))]);
  const sending = $derived(content ? sendState(content) : SendState.Nothing);
  const activeField = $derived(fields.find((f) => f.id === active));
  const selectedRect = $derived(activeField ? (rects[AREA + activeField.at] ?? null) : null);
  const hoverRect = $derived(hovered && hovered !== activeField?.at ? (rects[AREA + hovered] ?? null) : null);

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

  const box = (r: Rect) => `left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px`;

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

  async function over(e: PointerEvent) {
    if (measuring) {
      return;
    }
    measuring = true;
    const hit = await bridge.at(e.offsetX, e.offsetY);
    measuring = false;
    const at = hit ? sourceText(hit.source) : null;
    hovered = at && fieldsAt(fields, at).length ? at : null;
  }

  async function press(e: MouseEvent) {
    const hit = await bridge.at(e.offsetX, e.offsetY);
    const found = hit ? fieldsAt(fields, sourceText(hit.source)) : [];
    found.length ? reveal(found[0].id) : tell(NOT_SHARED);
  }

  const commit = (id: string, value: string) => toHost({ kind: ToHost.ContentSet, id, value });

  const send = () => toHost({ kind: ToHost.ContentSubmit, note });

  $effect(() => {
    if (!bridged) {
      return;
    }
    areas.forEach((at) => bridge.track(AREA + at, sourceOf(at)));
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
    });
    toHost({ kind: ToHost.Ready });
  });
</script>

<div class="client" data-testid="content-app">
  <div class="stage">
    <div class="page">
      {#if url}<iframe bind:this={frame} src={url} title="Your site" data-testid="app-frame"></iframe>{/if}
      {#if bridged}
        <div class="overlay" role="presentation" data-testid="content-overlay" onpointermove={over} onpointerleave={() => (hovered = null)} onclick={press}>
          {#each areas as at (at)}
            {@const rect = rects[AREA + at]}
            {#if rect}<div class="area" data-area={at} style={box(rect)}></div>{/if}
          {/each}
          {#if hoverRect}<div class="area hover" data-testid="hover-outline" style={box(hoverRect)}></div>{/if}
          {#if selectedRect && activeField}<div class="area picked" data-testid="selected-outline" style={box(selectedRect)}><span class="chip">{activeField.label}</span></div>{/if}
        </div>
      {/if}
      {#if notice}<div class="notice" role="status" data-testid="content-notice">{notice}</div>{/if}
    </div>
  </div>

  <aside class="panel" data-testid="content-panel">
    <header>
      <h1>Edit your site</h1>
      {#if content?.branch}
        <p class="status" data-testid="content-status"><span class="dot" class:sent={sending === SendState.Sent}></span>{sending === SendState.Sent ? 'Sent for review' : 'Draft, not live yet'}</p>
      {:else}
        <p class="status">Changes wait for your agency before going live.</p>
      {/if}
    </header>

    <div class="body">
      {#if content && !fields.length}
        {#each content.problems as problem (problem)}<p class="empty">{problem}</p>{/each}
      {/if}
      {#each groups as group (group.name)}
        <section data-group={group.name}>
          <h2>{group.name}</h2>
          {#each group.fields as field (field.id)}
            <ContentField {field} draft={drafts[field.id] ?? field.value} outcome={outcomes[field.id]} active={active === field.id} site={url ?? ''} onfocus={() => select(field.id)} ondraft={(value) => (drafts[field.id] = value)} oncommit={(value) => commit(field.id, value)} />
          {/each}
        </section>
      {/each}
    </div>

    {#if content}
      <footer>
        {#if content.changed.length}
          <details open={sending === SendState.Sent}>
            <summary>{content.changed.length} change{content.changed.length === 1 ? '' : 's'}</summary>
            <ChangedList changed={content.changed} />
          </details>
        {/if}
        {#if sending === SendState.Sent}
          <p class="sent" data-testid="content-sent">Your agency will check it before it goes live.</p>
        {:else}
          <input class="note" type="text" placeholder="Add a note for your agency" bind:value={note} disabled={sending === SendState.Nothing} />
          <button type="button" class="send" data-action="send-for-review" disabled={sending !== SendState.Ready} onclick={send}><Send size={14} />Send for review</button>
        {/if}
      </footer>
    {/if}
  </aside>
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

  .overlay {
    position: absolute;
    inset: 0;
    cursor: pointer;
  }

  .area {
    position: absolute;
    border-radius: var(--ui-radius-sm);
    outline: 1px dashed color-mix(in srgb, var(--ui-accent) 55%, transparent);
    outline-offset: 2px;
    pointer-events: none;
    transition: outline-color var(--ui-dur-fast);
  }

  .area.hover {
    outline: 2px solid color-mix(in srgb, var(--ui-accent) 70%, transparent);
    background: color-mix(in srgb, var(--ui-accent) 8%, transparent);
  }

  .area.picked {
    outline: 2px solid var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
  }

  .chip {
    position: absolute;
    bottom: 100%;
    left: -2px;
    margin-bottom: 6px;
    padding: 2px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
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

  .panel {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
  }

  header {
    padding: 20px 20px 12px;
  }

  h1 {
    margin: 0 0 4px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .dot.sent {
    background: var(--ui-accent);
  }

  .body {
    padding: 0 20px 16px;
    overflow-y: auto;
  }

  section {
    padding: 14px 0 6px;
    border-top: 1px solid var(--ui-divider);
  }

  section:first-child {
    border-top: 0;
  }

  h2 {
    margin: 0 0 6px;
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .empty {
    color: var(--ui-text-2);
    font-size: var(--ui-text-md);
    line-height: 1.5;
  }

  footer {
    display: grid;
    gap: 10px;
    padding: 14px 20px 20px;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  summary {
    margin-bottom: 8px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .note {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
  }

  .note:disabled {
    opacity: 0.5;
  }

  .send {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 36px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-md);
    font-weight: 600;
    cursor: pointer;
  }

  .send:disabled {
    background: var(--ui-input);
    color: var(--ui-text-3);
    cursor: not-allowed;
  }

  .sent {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }
</style>
