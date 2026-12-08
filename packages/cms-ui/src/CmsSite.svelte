<script lang="ts">
  import { onMount } from 'svelte';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
    import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import type { Field } from '@feega/site-text/fields';
  import ChangedList from '../../../inspect/src/webview/ChangedList.svelte';
  import CollectionsBar from '../../../inspect/src/webview/CollectionsBar.svelte';
  import PageForm from '../../../inspect/src/webview/PageForm.svelte';
  import { CollectionKind, DataSection } from '../../../inspect/src/webview/cms';
  import type { FormItem } from '../../../inspect/src/webview/page-form';
  import { pageTitle } from '../../../inspect/src/webview/page-title';
  import { changesOf, dotsOf, entriesOf, groupOf, itemsOf, publishedBy, remoteDrafts, sectionsOf, setDraft, type Drafts } from './model';
  import { Decision, Layout, Phase, Preview, type Saved, type Scheduled, type SitePort, type ViewItem, type ViewRows } from './port';

  type PageState = { fields: Field[]; drafts: Drafts; preview: Preview };

  type Props = { port: SitePort; layout?: Layout; route?: string; pagesOpen?: boolean };

  let { port, layout = Layout.Wide, route = '/', pagesOpen = true }: Props = $props();

  const POLL_MS = 2000;
  const MS_PER_MINUTE = 60_000;
  const PENDING_NOTE = 'Waiting for approval';
  const PENDING = 'pending';
  const DRAFT_LEAD = 'Edit the text and pictures of this page. Changes save as a draft and go live only when you publish.';

  let routes = $state<string[]>([]);
  let here = $state('/');
  let states = $state<Record<string, PageState>>({});
  let sent = $state<Set<string>>(new Set());
  let phase = $state<Phase>(Phase.Idle);
  let message = $state('');
  let loading = $state(true);
  let drawer = $state(false);
  let changesOpen = $state(false);
  let remote = $state<Saved[]>([]);
  let scheduled = $state<Scheduled[]>([]);
  let scheduling = $state(false);
  let runAt = $state('');
  let moving = $state<{ id: string; at: string } | null>(null);
  let notice = $state('');
  let viewItems = $state<ViewItem[]>([]);
  let viewOpen = $state<string | null>(null);
  let viewRows = $state<ViewRows | null>(null);
  let reviewer = $state(false);
  let root: HTMLElement;
  const busy = new Set<string>();

  const page = $derived(states[here]);
  const fields = $derived(page?.fields ?? []);
  const drafts = $derived(page?.drafts ?? {});
  const items = $derived(itemsOf(fields, drafts, remote.filter((one) => one.route === here)));
  const everyField = $derived(Object.values(states).flatMap((state) => state.fields));
  const everyDraft = $derived(Object.assign({}, ...Object.values(states).map((state) => state.drafts)) as Drafts);
  const changes = $derived(changesOf(everyField, everyDraft, remote));
  const drafted = $derived(new Set(Object.keys(states).filter((key) => Object.keys(states[key].drafts).length > 0)));
  const dots = $derived(dotsOf(drafted, sent));
  const selection = $derived({ kind: CollectionKind.Pages as const, route: here });
  const waiting = $derived(scheduled.filter((one) => one.status === 'scheduled' || one.status === 'running' || one.status === 'failed'));
  const awaiting = $derived(remote.filter((one) => one.status === PENDING));
  const idle = $derived(changes.length === 0 || phase === Phase.Sending);

  async function load(next: string) {
    here = next;
    viewOpen = null;
    loading = true;
    if (!states[next]) {
      const loaded = await port.fields(next);
      states[next] = { fields: loaded.fields, drafts: {}, preview: loaded.preview };
    }
    loading = false;
    await refresh();
  }

  function choose(next: string) {
    drawer = false;
    if (next === here && !viewOpen) {
      viewOpen = null;
      return;
    }
    port.openPage(next);
    void load(next);
  }

  async function refresh() {
    const [saved, listed] = await Promise.all([port.drafts(), port.schedules()]);
    remote = saved;
    scheduled = listed;
    notice = listed.find((one) => one.status === 'failed')?.error ?? '';
    for (const [key, state] of Object.entries(states)) {
      const done = publishedBy(state.fields, saved.filter((draft) => draft.route === key));
      if (done.length > 0) {
        state.fields = state.fields.map((field) => ({ ...field, text: done.find((one) => one.id === field.id)?.text ?? field.text }));
        done.forEach((one) => port.rebase(one.id, one.text));
        sent = new Set([...sent, key]);
      }
      const next = remoteDrafts(state.fields, state.drafts, saved.filter((draft) => draft.route === key), busy);
      if (key === here) {
        show(state.fields, state.drafts, next);
      }
      state.drafts = next;
    }
  }

  function show(list: Field[], before: Drafts, after: Drafts) {
    for (const field of list) {
      if (after[field.id] === before[field.id] || document.activeElement?.closest(`[data-field-at="${field.id}"]`)) {
        continue;
      }
      after[field.id] === undefined ? port.reset(field.id) : port.draft(field.id, after[field.id]);
    }
  }

  async function keep(routeKey: string, touched: Field[], after: Drafts) {
    const ids = touched.map((field) => field.id);
    ids.forEach((id) => busy.add(id));
    const originals = [...new Set(touched.map((field) => field.text))];
    for (const original of originals) {
      const field = touched.find((candidate) => candidate.text === original)!;
      const done = await port.saveDraft(routeKey, original, after[field.id] ?? original);
      if (!done.ok) {
        message = done.error;
      }
    }
    ids.forEach((id) => busy.delete(id));
    await refresh();
  }

  function edit(item: FormItem, value: string) {
    const before = drafts;
    const after = setDraft(fields, before, item.key, value);
    states[here].drafts = after;
    const touched = fields.filter((field) => after[field.id] !== before[field.id]);
    for (const field of touched) {
      after[field.id] === undefined ? port.reset(field.id) : port.draft(field.id, after[field.id]);
    }
    phase = Phase.Idle;
    void keep(here, touched, after);
  }

  function typing(item: FormItem, value: string) {
    groupOf(fields, item.key).forEach((field) => port.draft(field.id, value));
  }

  async function discard() {
    for (const [key, state] of Object.entries(states)) {
      const touched = state.fields.filter((field) => state.drafts[field.id] !== undefined);
      touched.forEach((field) => port.reset(field.id));
      state.drafts = {};
      await keep(key, touched, {});
    }
    message = '';
  }

  async function publish() {
    phase = Phase.Sending;
    message = '';
    const reply = await port.publish();
    if (!reply.ok) {
      phase = Phase.Idle;
      message = reply.error;
      await refresh();
      return;
    }
    for (const [key, state] of Object.entries(states)) {
      if (Object.keys(state.drafts).length === 0) {
        continue;
      }
      sent = new Set([...sent, key]);
      state.fields = state.fields.map((field) => (state.drafts[field.id] === undefined ? field : { ...field, text: state.drafts[field.id] }));
      state.fields.forEach((field) => state.drafts[field.id] !== undefined && port.rebase(field.id, field.text));
      state.drafts = {};
    }
    phase = Phase.Sent;
    message = reply.sha ? `Published · ${reply.sha.slice(0, 7)}` : PENDING_NOTE;
    await refresh();
  }

  async function decide(decision: Decision) {
    phase = Phase.Sending;
    const done = await port.review(decision);
    phase = Phase.Idle;
    message = done.ok ? (decision === Decision.Approve ? 'Approved and published' : 'Sent back to draft') : done.error;
    await refresh();
  }

  async function plan() {
    const at = new Date(runAt);
    if (Number.isNaN(at.getTime())) {
      message = 'Pick a date and time';
      return;
    }
    const done = await port.schedule(at.toISOString());
    message = done.ok ? 'Scheduled' : done.error;
    scheduling = done.ok ? false : scheduling;
    await refresh();
  }

  async function cancel(id: string) {
    const done = await port.changeSchedule(id);
    message = done.ok ? 'Schedule cancelled' : done.error;
    await refresh();
  }

  async function move() {
    if (!moving) {
      return;
    }
    const done = await port.changeSchedule(moving.id, new Date(moving.at).toISOString());
    message = done.ok ? 'Rescheduled' : done.error;
    moving = done.ok ? null : moving;
    await refresh();
  }

  async function openView(id: string) {
    viewOpen = id;
    viewRows = null;
    viewRows = await port.readView(id);
  }

  const localTime = (iso: string) => new Date(iso).toLocaleString();
  const utcTime = (iso: string) => new Date(iso).toISOString().slice(0, 16).replace('T', ' ');
  const inputValue = (iso: string) => new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * MS_PER_MINUTE).toISOString().slice(0, 16);
  const columnsOf = (rows: ViewRows['rows']) => [...new Set(rows.flatMap((row) => Object.keys(row)))];

  function focused(event: FocusEvent) {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-field-at]')?.dataset.fieldAt;
    id && port.focus(id);
  }

  onMount(() => {
    const stopPick = port.onPick((id) => {
      viewOpen = null;
      const input = root.querySelector<HTMLElement>(`[data-field-at="${id}"] input, [data-field-at="${id}"] textarea`);
      input?.focus();
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const stopPage = port.onPage((next) => {
      void load(next);
    });
    const poll = setInterval(() => void refresh(), POLL_MS);
    void port.pages().then((list) => (routes = list));
    void port.views().then((list) => (viewItems = list));
    void port.reviewer().then((can) => (reviewer = can));
    void load(route);

    return () => {
      stopPick();
      stopPage();
      clearInterval(poll);
    };
  });
</script>

<div class="cms" data-layout={layout} data-pages={pagesOpen} data-testid="cms-site" bind:this={root} onfocusin={focused}>
  <aside class="pages" data-open={drawer}>
    {#if layout === Layout.Narrow}
      <button type="button" class="drawer" aria-expanded={drawer} data-testid="pages-toggle" onclick={() => (drawer = !drawer)}>{viewOpen ? 'Data' : pageTitle(here)}<ChevronDown size={14} /></button>
    {/if}
    {#if layout === Layout.Wide || drawer}
      <CollectionsBar pages={entriesOf(routes, here)} views={[]} {dots} {selection} data={DataSection.Hidden} onpage={choose} onview={() => undefined} onlink={() => undefined} />
      {#if viewItems.length > 0}
        <ul class="views" data-testid="views">
          <li class="head">Data</li>
          {#each viewItems as one (one.id)}
            <li><button type="button" data-testid="view-item" data-active={viewOpen === one.id} onclick={() => void openView(one.id)}>{one.title}</button></li>
          {/each}
        </ul>
      {/if}
    {/if}
  </aside>

  <main>
    <div class="cms-bar" data-testid="send-bar" data-phase={phase}>
      {#if message}<span class="msg" data-testid="send-message">{message}</span>{/if}
      <span class="spacer"></span>
      <button type="button" class="chip" class:on={changesOpen} aria-expanded={changesOpen} data-testid="changes-toggle" onclick={() => (changesOpen = !changesOpen)}>Changes{#if changes.length > 0}<span class="chip-count" data-testid="change-count">{changes.length}</span>{/if}</button>
      <button type="button" class="chip" disabled={idle} onclick={() => void discard()}>Discard</button>
      <button type="button" class="chip" data-testid="schedule" disabled={idle} onclick={() => (scheduling = !scheduling)}><CalendarClock size={13} />Schedule</button>
      <button type="button" class="publish" data-testid="publish" disabled={idle} onclick={() => void publish()}>{phase === Phase.Sending ? 'Publishing' : 'Publish'}</button>
    </div>
    <div class="banners">
      {#if notice}
        <p class="alert" data-testid="schedule-failed">A scheduled publish failed: {notice}</p>
      {/if}
      {#if waiting.length > 0}
        <ul class="schedules" data-testid="schedules">
          {#each waiting as one (one.id)}
            <li data-testid="schedule-row" data-status={one.status}>
              <span class="when">{localTime(one.runAt)} <small>{utcTime(one.runAt)} UTC</small></span>
              <span class="state">{one.status} · {one.changes} {one.changes === 1 ? 'change' : 'changes'} · {one.by}</span>
              {#if moving?.id === one.id}
                <input type="datetime-local" bind:value={moving.at} data-testid="reschedule-at" />
                <button type="button" class="ghost" data-testid="reschedule-confirm" onclick={() => void move()}>Save</button>
              {:else if one.status === 'scheduled' || one.status === 'failed'}
                <button type="button" class="ghost" data-testid="reschedule" onclick={() => (moving = { id: one.id, at: inputValue(one.runAt) })}>Reschedule</button>
              {/if}
              {#if one.status === 'scheduled'}
                <button type="button" class="ghost" data-testid="cancel-schedule" onclick={() => void cancel(one.id)}>Cancel</button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if awaiting.length > 0}
        <div class="row" data-testid="approval">
          <span class="count">{awaiting.length} {PENDING_NOTE.toLowerCase()}</span>
          {#if reviewer}
            <button type="button" class="ghost" data-testid="reject" disabled={phase === Phase.Sending} onclick={() => void decide(Decision.Reject)}>Reject</button>
            <button type="button" class="send" data-testid="approve" disabled={phase === Phase.Sending} onclick={() => void decide(Decision.Approve)}>Approve and publish</button>
          {/if}
        </div>
      {/if}
      {#if scheduling}
        <div class="row plan">
          <input type="datetime-local" bind:value={runAt} data-testid="schedule-at" />
          <button type="button" class="ghost" data-testid="schedule-confirm" disabled={!runAt} onclick={() => void plan()}>Schedule</button>
          <button type="button" class="ghost" onclick={() => (scheduling = false)}>Close</button>
        </div>
      {/if}
    </div>
    <div class="scroll">
      {#if viewOpen}
        <section class="data" data-testid="view-table">
          <h2>{viewRows?.title ?? 'Loading'}</h2>
          {#if viewRows?.error}
            <p class="note" data-testid="view-error">{viewRows.error}</p>
          {:else if viewRows}
            <table>
              <thead><tr>{#each columnsOf(viewRows.rows) as column (column)}<th>{column}</th>{/each}</tr></thead>
              <tbody>
                {#each viewRows.rows as row, at (at)}
                  <tr>{#each columnsOf(viewRows.rows) as column (column)}<td>{row[column] ?? ''}</td>{/each}</tr>
                {/each}
              </tbody>
            </table>
            <p class="total">{viewRows.total} {viewRows.total === 1 ? 'row' : 'rows'}</p>
          {/if}
        </section>
      {:else}
        {#if page?.preview === Preview.Unavailable}
          <p class="note" data-testid="no-preview">The live page is not connected. Add the Feega script to the site or install the Feega extension to edit on the page. You can still change the texts below.</p>
        {/if}
        <PageForm title={pageTitle(here)} lead={DRAFT_LEAD} sections={sectionsOf(items)} base="" ready={!loading} uploads={false} onset={edit} onsrc={() => undefined} onalt={() => undefined} onupload={() => undefined} ontyping={typing} />
      {/if}
    </div>
    {#if changesOpen}
      <div class="cms-changes" data-testid="cms-changes"><ChangedList changed={changes} /></div>
    {/if}
  </main>
</div>

<style>
  .cms {
    display: grid;
    grid-template-columns: 232px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  .cms[data-pages='false'] {
    grid-template-columns: 0 minmax(0, 1fr);
  }

  .cms[data-pages='false'] .pages {
    display: none;
  }

  .cms[data-layout='narrow'] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .pages {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: auto;
    border-right: 1px solid var(--ui-divider);
  }

  .pages :global(.search) {
    max-width: calc(100% - 20px);
    box-sizing: border-box;
  }

  [data-layout='narrow'] .pages {
    border-right: 0;
    border-bottom: 1px solid var(--ui-divider);
  }

  [data-layout='narrow'] .pages[data-open='true'] {
    max-height: 45vh;
    overflow: auto;
  }

  .drawer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 10px 14px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  main {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .cms-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 44px;
    padding: 0 14px 0 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  [data-layout='narrow'] .cms-bar {
    flex-wrap: wrap;
    height: auto;
    min-height: 44px;
    padding: 6px 14px;
  }

  [data-layout='narrow'] .msg {
    order: -1;
    flex: 1 0 100%;
  }

  .spacer {
    flex: 1;
  }

  .banners:not(:empty) {
    padding: 10px 14px 0;
  }

  .cms-changes {
    position: absolute;
    top: 44px;
    right: 0;
    bottom: 0;
    z-index: 5;
    width: 340px;
    overflow: auto;
    padding: 10px 14px;
    box-sizing: border-box;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    box-shadow: -12px 0 24px rgb(0 0 0 / 0.12);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .chip:hover:not(:disabled) {
    color: var(--ui-text);
  }

  .chip.on {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .chip:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .chip-count {
    min-width: 16px;
    padding: 0 5px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: 10px;
    line-height: 16px;
    text-align: center;
  }

  .publish {
    height: 26px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .publish:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  [data-layout='narrow'] .scroll :global(.form) {
    padding: 16px 14px 24px;
  }

  .note {
    margin: 12px 20px 0;
    padding: 8px 12px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .count {
    font-size: var(--ui-text-sm);
    color: var(--ui-text-2);
  }

  .msg {
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .row .count {
    margin-right: auto;
  }

  .ghost {
    background: var(--ui-divider);
    color: var(--ui-text);
  }

  .send {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-weight: 600;
  }

  .row button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .views {
    margin: 0;
    padding: 8px 10px;
    border-top: 1px solid var(--ui-divider);
    list-style: none;
  }

  .views .head {
    padding: 4px 6px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .views button {
    width: 100%;
    padding: 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .views button[data-active='true'] {
    background: var(--ui-input);
  }

  .data {
    padding: 16px 20px;
  }

  .data h2 {
    margin: 0 0 12px;
    font-size: var(--ui-text-md, 15px);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--ui-text-sm);
  }

  th,
  td {
    padding: 6px 8px;
    border-bottom: 1px solid var(--ui-divider);
    text-align: left;
  }

  th {
    color: var(--ui-text-3);
    font-weight: 500;
  }

  .total {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .alert {
    margin: 0 0 8px;
    padding: 6px 10px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-orange) 14%, transparent);
    font-size: var(--ui-text-xs);
  }

  .schedules {
    display: grid;
    gap: 6px;
    margin: 0 0 8px;
    padding: 0;
    list-style: none;
    font-size: var(--ui-text-xs);
  }

  .schedules li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .schedules .when {
    flex: 1 1 100%;
  }

  .schedules .state {
    flex: 1;
    min-width: 0;
    color: var(--ui-text-3);
  }

  .schedules button {
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    cursor: pointer;
    height: 24px;
    padding: 0 10px;
  }

  .plan {
    margin-bottom: 8px;
  }
</style>
