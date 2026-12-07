<script lang="ts">
  import { untrack } from 'svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Lock from '@lucide/svelte/icons/lock';
  import MonitorUp from '@lucide/svelte/icons/monitor-up';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import { columnTypeOf, inputOf, problemWith } from '../host/data/column-types';
  import { ChartType, ColumnType, Shape, ViewMode, type Cell, type DataResult, type Row } from '../host/data/data-model';
  import { changeKey, countOf, settle, stage, type Change, type Outcomes, type Pending } from './data-edit';
  import { SortDir, bigNumber, chartBox, chartPoints, columnsOf, filtered, label, nextSort, sorted, text, initialSort, type Sort } from './data-view';

  type Props = {
    result: DataResult;
    busy: boolean;
    outcomes: Outcomes;
    onrefresh: () => void;
    onmore: () => void;
    onsave: (changes: Change[]) => void;
    onshow: ((row: Row) => void) | null;
  };

  let { result, busy, outcomes, onrefresh, onmore, onsave, onshow }: Props = $props();

  const TICK_MS = 1000;
  const MINUTE_S = 60;
  const LONG_TEXT = 60;

  let query = $state('');
  let sort = $state<Sort>(null);
  let pending = $state<Pending>({});
  let confirming = $state(false);
  let sheet = $state<Row | null>(null);
  let hovered = $state<number | null>(null);
  let now = $state(Date.now());

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS);
    return () => clearInterval(timer);
  });

  const viewId = $derived(result.id);

  $effect(() => {
    viewId;
    untrack(() => {
      query = '';
      sort = initialSort(result.show);
      pending = {};
      confirming = false;
      sheet = null;
    });
  });

  $effect(() => {
    pending = settle(untrack(() => pending), outcomes);
  });

  $effect(() => {
    const rows = result.rows;
    const open = untrack(() => sheet);
    if (open && writable) {
      sheet = rows.find((r) => r[writable.key] === open[writable.key]) ?? null;
    }
  });

  const ago = $derived.by(() => {
    const seconds = Math.max(0, Math.round((now - result.at) / 1000));

    return seconds < MINUTE_S ? `${seconds}s ago` : `${Math.floor(seconds / MINUTE_S)}m ago`;
  });

  const writable = $derived(result.mode === ViewMode.Write && result.write ? result.write : null);
  const editable = (row: Row, column: string) => Boolean(writable?.columns.includes(column) && row[writable.key] !== undefined);
  const typeOf = (column: string) => columnTypeOf(writable?.types, result.rows, column);
  const columns = $derived(columnsOf(result.show, result.rows));
  const shown = $derived(sorted(filtered(result.rows, query), sort));
  const big = $derived(bigNumber(result));
  const plot = $derived(chartPoints(result));
  const searchable = $derived(result.shape === Shape.Table || result.shape === Shape.Cards || result.shape === Shape.List);
  const count = $derived(countOf(pending));
  const more = $derived(result.total > result.rows.length);

  const keyOf = (row: Row) => (writable ? row[writable.key] : null);
  const changeOf = (row: Row, column: string) => pending[changeKey(keyOf(row), column)];
  const valueOf = (row: Row, column: string): Cell => (changeOf(row, column) ? changeOf(row, column).value : row[column]);
  const failure = (row: Row, column: string) => {
    const outcome = outcomes[changeKey(keyOf(row), column)];

    return outcome && !outcome.ok ? (outcome.reason ?? 'Not saved') : null;
  };
  const invalid = (row: Row, column: string) => {
    const value = valueOf(row, column);

    return value === null || value === undefined ? null : problemWith(typeOf(column), value);
  };
  const anyInvalid = $derived(Object.values(pending).some((c) => problemWith(typeOf(c.column), c.value)));

  function edit(row: Row, column: string, value: Cell) {
    pending = stage(pending, keyOf(row), column, value, row[column] ?? null);
  }

  const typed = (row: Row, column: string, event: Event) => edit(row, column, inputOf(typeOf(column), (event.currentTarget as HTMLInputElement).value));

  function save() {
    confirming = false;
    onsave(Object.values(pending));
  }

  const shownText = (row: Row, column: string) => (typeOf(column) === ColumnType.Date && !changeOf(row, column) ? text(row[column]) : rawText(valueOf(row, column)));
  const rawText = (value: Cell | undefined) => (value === null || value === undefined ? '' : String(value));
</script>

{#snippet editor(row: Row, column: string)}
  {@const error = failure(row, column)}
  {@const problem = invalid(row, column)}
  {#if typeOf(column) === ColumnType.Boolean}
    <button type="button" class="switch" role="switch" aria-checked={Boolean(valueOf(row, column))} aria-label={label(column)} data-testid="data-toggle" onclick={(e) => (e.stopPropagation(), edit(row, column, !valueOf(row, column)))}><span class="knob"></span></button>
  {:else}
    <input class="cell-input" class:changed={Boolean(changeOf(row, column))} class:bad={Boolean(problem || error)} class:num={typeOf(column) === ColumnType.Number} type="text" value={shownText(row, column)} placeholder={typeOf(column) === ColumnType.Date ? 'YYYY-MM-DD' : ''} aria-label={label(column)} data-testid="data-cell-input" onclick={(e) => e.stopPropagation()} onchange={(e) => typed(row, column, e)} />
  {/if}
  {#if problem}<span class="cell-error" data-testid="data-cell-error">{label(column)} {problem}</span>{:else if error}<span class="cell-error" data-testid="data-cell-error">{error}</span>{/if}
{/snippet}

<section class="panel" data-testid="data-view" data-shape={result.shape} aria-label={result.title}>
  <header>
    <div class="titles">
      <h2>{result.title}</h2>
      {#if result.description}<p class="desc">{result.description}</p>{/if}
    </div>
    {#if result.mode === ViewMode.Write}
      <span class="tag editable" data-testid="data-source">{result.source} · Editable</span>
    {:else}
      <span class="tag" data-testid="data-source"><Lock size={10} />Read only</span>
    {/if}
    {#if searchable && !result.error}
      <label class="search"><Search size={13} /><input type="search" placeholder="Search" bind:value={query} data-testid="data-search" /></label>
    {/if}
    <span class="meta" data-testid="data-updated">Updated {ago}</span>
    <button type="button" class="icon" class:spin={busy} title="Refresh" aria-label="Refresh" data-testid="data-refresh" onclick={onrefresh}><RefreshCw size={14} /></button>
  </header>

  <div class="main">
    <div class="body">
      {#if result.error}
        <div class="error" data-testid="data-error" role="alert"><strong>Could not load this view</strong><span>{result.error}</span></div>
      {:else if !result.rows.length}
        <p class="empty" data-testid="data-empty">No rows.</p>
      {:else if result.shape === Shape.Number && big}
        <div class="number" data-testid="data-number"><span class="value">{big.value}</span><span class="cap">{big.caption}</span></div>
      {:else if result.shape === Shape.Chart}
        <div class="chart" data-testid="data-chart" data-type={result.show.chart}>
          <svg viewBox={`0 0 ${chartBox.w} ${chartBox.h}`} role="img" aria-label={result.title} onpointerleave={() => (hovered = null)}>
            {#each plot.ticks as tick (tick.y)}
              <line x1={chartBox.left} x2={chartBox.w - chartBox.right} y1={tick.y} y2={tick.y} class="grid" />
              <text x={chartBox.left - 8} y={tick.y + 4} class="axis" text-anchor="end">{tick.text}</text>
            {/each}
            {#if result.show.chart === ChartType.Bar}
              {#each plot.points as p, i (i)}
                <rect x={p.x - plot.step * 0.32} y={p.y} width={plot.step * 0.64} height={plot.floor - p.y} rx="3" class="bar" class:hot={hovered === i} onpointerenter={() => (hovered = i)} role="presentation" />
              {/each}
            {:else}
              <path d={plot.points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')} class="stroke" />
              {#each plot.points as p, i (i)}<circle cx={p.x} cy={p.y} r={hovered === i ? 5 : 3} class="dot" onpointerenter={() => (hovered = i)} role="presentation" />{/each}
            {/if}
            {#each plot.points as p, i (i)}
              {#if plot.points.length <= 8 || i % Math.ceil(plot.points.length / 8) === 0}<text x={p.x} y={chartBox.h - 8} class="axis" text-anchor="middle">{p.name.length > 10 ? p.name.slice(5) : p.name}</text>{/if}
            {/each}
            {#if hovered !== null}
              {@const p = plot.points[hovered]}
              <g class="tip" transform={`translate(${Math.min(Math.max(p.x, 60), chartBox.w - 60)},${Math.max(p.y - 12, 22)})`}><rect x="-48" y="-18" width="96" height="22" rx="6" /><text text-anchor="middle" y="-3">{p.name}: {text(p.value)}</text></g>
            {/if}
          </svg>
        </div>
      {:else if result.shape === Shape.Cards}
        <div class="cards" data-testid="data-cards">
          {#each shown as row, i (i)}
            {@const badge = result.show.badge}
            <article class="card" class:on={sheet === row} data-testid="data-card" onclick={() => (sheet = row)} role="presentation">
              <div class="card-head">
                <strong>{text(row[result.show.title ?? ''])}</strong>
                {#if badge && editable(row, badge) && typeOf(badge) === ColumnType.Boolean}
                  <span class="badge-edit">{@render editor(row, badge)}<span class="switch-text">{label(badge)}</span></span>
                {:else if badge}
                  <span class="pill" class:yes={row[badge] === true}>{typeof row[badge] === 'boolean' ? `${label(badge)}: ${row[badge] ? 'yes' : 'no'}` : text(row[badge])}</span>
                {/if}
              </div>
              {#if result.show.subtitle}<span class="sub">{text(row[result.show.subtitle])}</span>{/if}
              {#if result.show.body}<p class="text">{text(row[result.show.body])}</p>{/if}
            </article>
          {:else}
            <p class="empty">Nothing matches "{query}".</p>
          {/each}
        </div>
      {:else if result.shape === Shape.List}
        <ul class="list" data-testid="data-list">
          {#each shown as row, i (i)}
            <li class:on={sheet === row}><button type="button" data-testid="data-list-row" onclick={() => (sheet = row)}><strong>{text(row[result.show.title ?? ''])}</strong>{#if result.show.subtitle}<span class="sub">{text(row[result.show.subtitle])}</span>{/if}</button></li>
          {:else}
            <li class="empty">Nothing matches "{query}".</li>
          {/each}
        </ul>
      {:else}
        <table data-testid="data-table">
          <thead>
            <tr>
              {#each columns as column (column)}
                <th aria-sort={sort?.column === column ? (sort.dir === SortDir.Asc ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" data-testid="data-sort" onclick={() => (sort = nextSort(sort, column))}>{label(column)}{#if sort?.column === column}{#if sort.dir === SortDir.Asc}<ArrowUp size={11} />{:else}<ArrowDown size={11} />{/if}{/if}</button>
                </th>
              {/each}
              {#if onshow}<th class="action"></th>{/if}
            </tr>
          </thead>
          <tbody>
            {#each shown as row, i (i)}
              <tr data-testid="data-row">
                {#each columns as column (column)}
                  <td class:num={typeof row[column] === 'number'} class:edit={editable(row, column)}>
                    {#if editable(row, column)}{@render editor(row, column)}{:else}{text(row[column])}{/if}
                  </td>
                {/each}
                {#if onshow}<td class="action"><button type="button" class="icon" title="Show on page" aria-label="Show on page" data-testid="data-show" onclick={() => onshow(row)}><MonitorUp size={14} /></button></td>{/if}
              </tr>
            {:else}
              <tr><td colspan={columns.length} class="empty">Nothing matches "{query}".</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#if more && !result.error}
        <div class="more" data-testid="data-more"><span>Showing {result.rows.length.toLocaleString('en-US')} of {result.total.toLocaleString('en-US')}</span><button type="button" class="ghost" data-testid="data-load-more" onclick={onmore}>Load more</button></div>
      {/if}
    </div>

    {#if sheet}
      <aside class="sheet" data-testid="data-sheet" aria-label="Row details">
        <header>
          <h3>{text(sheet[result.show.title ?? columns[0]])}</h3>
          <button type="button" class="icon" title="Close" aria-label="Close" data-testid="data-sheet-close" onclick={() => (sheet = null)}><X size={14} /></button>
        </header>
        <div class="fields">
          {#each Object.keys(sheet) as column (column)}
            <div class="sheet-field">
              <span class="sheet-label">{label(column)}</span>
              {#if editable(sheet, column)}
                {#if typeOf(column) === ColumnType.Text && (column === result.show.body || String(sheet[column] ?? '').length > LONG_TEXT)}
                  {@const error = failure(sheet, column)}
                  <textarea class="cell-input long" class:changed={Boolean(changeOf(sheet, column))} rows="5" aria-label={label(column)} data-testid="data-cell-input" onchange={(e) => edit(sheet!, column, e.currentTarget.value)}>{rawText(valueOf(sheet, column))}</textarea>
                  {#if error}<span class="cell-error" data-testid="data-cell-error">{error}</span>{/if}
                {:else}
                  <div class="editor">{@render editor(sheet, column)}</div>
                {/if}
              {:else}
                <span class="plain">{text(sheet[column]) || '—'}</span>
              {/if}
            </div>
          {/each}
        </div>
        {#if onshow}<footer><button type="button" class="ghost" data-testid="data-show" onclick={() => onshow(sheet!)}><MonitorUp size={13} />Show on page</button></footer>{/if}
      </aside>
    {/if}
  </div>

  {#if confirming && writable}
    <div class="bar confirm" data-testid="data-confirm" role="alertdialog" aria-label="Confirm changes">
      <span>Write <strong>{count} {count === 1 ? 'change' : 'changes'}</strong> to <strong>{writable.table}</strong>. This writes to your database.</span>
      <button type="button" class="ghost" data-testid="data-cancel" onclick={() => (confirming = false)}>Cancel</button>
      <button type="button" class="solid" data-testid="data-confirm-yes" onclick={save}>Confirm</button>
    </div>
  {:else if count}
    <footer class="bar" data-testid="data-pending" role="status">
      <span><strong>{count} {count === 1 ? 'change' : 'changes'}</strong>{#if anyInvalid} · fix the highlighted cells to save{/if}</span>
      <button type="button" class="ghost" data-testid="data-discard" onclick={() => ((pending = {}), (confirming = false))}>Discard</button>
      <button type="button" class="solid" data-testid="data-save" disabled={anyInvalid} onclick={() => (confirming = true)}>Save</button>
    </footer>
  {/if}
</section>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
    min-height: 48px;
    padding: 0 14px 0 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .titles {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
    flex: 1;
  }

  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  .desc {
    margin: 0;
    color: var(--ui-text-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag,
  .meta {
    color: var(--ui-text-3);
    white-space: nowrap;
    font-size: 11px;
  }

  .tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .tag.editable {
    text-transform: capitalize;
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    width: 160px;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .spin :global(svg) {
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .main {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .body {
    flex: 1;
    min-width: 0;
    overflow: auto;
  }

  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
  }

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    min-width: 120px;
    padding: 0;
    background: var(--ui-panel);
    border-bottom: 1px solid var(--ui-divider);
    text-align: left;
  }

  th.action,
  td.action {
    width: 44px;
    min-width: 0;
  }

  th button {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    padding: 10px 20px 10px 12px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-weight: 500;
    text-transform: capitalize;
    cursor: pointer;
  }

  th:first-child button,
  td:first-child {
    padding-left: 20px;
  }

  th button:hover {
    color: var(--ui-text);
  }

  td {
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
    max-width: 360px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  td {
    vertical-align: middle;
  }

  td.edit {
    padding: 5px 4px;
  }

  td.edit:first-child {
    padding-left: 12px;
  }

  td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  tbody tr:hover {
    background: color-mix(in srgb, var(--ui-input) 60%, transparent);
  }

  .cell-input {
    box-sizing: border-box;
    width: 100%;
    min-width: 90px;
    height: 26px;
    padding: 0 8px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text);
    font: inherit;
    outline: 0;
  }

  .cell-input.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .cell-input:hover {
    border-color: var(--ui-divider);
  }

  .cell-input:focus {
    border-color: var(--ui-accent);
    background: var(--ui-input);
  }

  .cell-input.changed {
    border-color: color-mix(in srgb, var(--ui-accent) 55%, transparent);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
  }

  .cell-input.bad {
    border-color: #e5484d;
  }

  .cell-input.long {
    height: auto;
    padding: 6px 8px;
    border-color: var(--ui-divider);
    resize: vertical;
    line-height: 1.45;
  }

  .cell-error {
    display: block;
    margin-top: 2px;
    padding: 0 8px;
    color: #e5484d;
    font-size: 11px;
    white-space: normal;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 12px;
    padding: 20px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px 16px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-input);
    cursor: pointer;
  }

  .card:hover {
    border-color: var(--ui-text-3);
  }

  .card.on {
    border-color: var(--ui-accent);
  }

  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .badge-edit {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: 11px;
  }

  .sub {
    color: var(--ui-text-3);
  }

  .text {
    margin: 0;
    color: var(--ui-text-2);
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .pill {
    padding: 2px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
    color: var(--ui-text-2);
    font-size: 11px;
    white-space: nowrap;
  }

  .pill.yes {
    background: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    color: var(--ui-accent);
  }

  .switch {
    display: inline-flex;
    align-items: center;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .knob {
    position: relative;
    width: 28px;
    height: 16px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
    transition: background 0.15s;
  }

  .knob::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }

  .switch[aria-checked='true'] .knob {
    background: var(--ui-accent);
  }

  .switch[aria-checked='true'] .knob::after {
    transform: translateX(12px);
  }

  .list {
    margin: 0;
    padding: 4px 0;
    list-style: none;
  }

  .list button {
    display: flex;
    align-items: baseline;
    gap: 10px;
    width: 100%;
    padding: 10px 20px;
    border: 0;
    border-bottom: 1px solid var(--ui-divider);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .list li.on button,
  .list button:hover {
    background: var(--ui-input);
  }

  .number {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    height: 100%;
    padding: 0 40px;
  }

  .value {
    font-size: 96px;
    line-height: 1;
    font-weight: 600;
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
  }

  .cap {
    color: var(--ui-text-3);
    text-transform: capitalize;
  }

  .chart {
    height: 100%;
    padding: 20px;
  }

  svg {
    width: 100%;
    height: 100%;
  }

  .grid {
    stroke: var(--ui-divider);
  }

  .axis {
    fill: var(--ui-text-3);
    font-size: 10.5px;
  }

  .stroke {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 2;
  }

  .dot {
    fill: var(--ui-accent);
  }

  .bar {
    fill: var(--ui-accent);
    opacity: 0.85;
  }

  .bar.hot {
    opacity: 1;
  }

  .tip rect {
    fill: var(--ui-text);
  }

  .tip text {
    fill: var(--ui-panel);
    font-size: 10.5px;
  }

  .empty {
    margin: 0;
    padding: 20px;
    color: var(--ui-text-3);
  }

  .error {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 20px;
    padding: 12px 14px;
    border: 1px solid color-mix(in srgb, #e5484d 40%, transparent);
    border-radius: var(--ui-radius-lg, 10px);
    background: color-mix(in srgb, #e5484d 8%, transparent);
    user-select: text;
  }

  .error span {
    color: var(--ui-text-2);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    word-break: break-word;
  }

  .more {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 14px;
    color: var(--ui-text-3);
  }

  .sheet {
    display: flex;
    flex-direction: column;
    flex: none;
    width: 360px;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .sheet h3 {
    margin: 0;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 600;
  }

  .fields {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 14px 20px;
  }

  .sheet-field {
    display: grid;
    gap: 4px;
    margin-bottom: 14px;
  }

  .sheet-label {
    color: var(--ui-text-3);
    font-size: 11px;
    text-transform: capitalize;
  }

  .plain {
    color: var(--ui-text-2);
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
    user-select: text;
  }

  .editor :global(.cell-input) {
    border-color: var(--ui-divider);
  }

  .sheet > footer {
    flex: none;
    min-height: 0;
    padding: 12px 20px;
    border-top: 1px solid var(--ui-divider);
    border-bottom: 0;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
    min-height: 0;
    padding: 10px 20px;
    border-top: 1px solid var(--ui-divider);
    border-bottom: 0;
    background: var(--ui-input);
  }

  .bar span {
    flex: 1;
    color: var(--ui-text-2);
  }

  .ghost,
  .solid {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    cursor: pointer;
  }

  .ghost {
    background: var(--ui-divider);
    color: var(--ui-text);
  }

  .solid {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .solid:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
</style>
