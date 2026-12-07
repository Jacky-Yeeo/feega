<script lang="ts">
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import { ChartType, Shape, ViewMode, type Cell, type DataResult, type Row } from '../host/data/data-model';
  import { SortDir, bigNumber, chartBox, chartPoints, columnsOf, filtered, label, nextSort, sorted, text, initialSort, type Sort } from './data-view';

  type Props = {
    result: DataResult;
    busy: boolean;
    note: string | null;
    onrefresh: () => void;
    onclose: () => void;
    onwrite: (key: Cell, column: string, value: Cell) => void;
    onrow: (row: Row) => void;
  };

  let { result, busy, note, onrefresh, onclose, onwrite, onrow }: Props = $props();

  type Ask = { row: Row; column: string; value: Cell };

  const TICK_MS = 1000;
  const MINUTE_S = 60;

  let query = $state('');
  let sort = $state<Sort>(null);
  let ask = $state<Ask | null>(null);
  let selected = $state<number | null>(null);
  let hovered = $state<number | null>(null);
  let now = $state(Date.now());

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS);
    return () => clearInterval(timer);
  });

  $effect(() => {
    result.id;
    query = '';
    sort = initialSort(result.show);
    ask = null;
    selected = null;
  });

  const ago = $derived.by(() => {
    const seconds = Math.max(0, Math.round((now - result.at) / 1000));

    return seconds < MINUTE_S ? `${seconds}s ago` : `${Math.floor(seconds / MINUTE_S)}m ago`;
  });

  const writable = $derived(result.mode === ViewMode.Write && result.write ? result.write : null);
  const editable = (column: string) => Boolean(writable?.columns.includes(column));
  const columns = $derived(columnsOf(result.show, result.rows));
  const shown = $derived(sorted(filtered(result.rows, query), sort));
  const big = $derived(bigNumber(result));
  const plot = $derived(chartPoints(result));
  const searchable = $derived(result.shape === Shape.Table || result.shape === Shape.Cards || result.shape === Shape.List);

  const flip = (row: Row, column: string): Cell => (typeof row[column] === 'boolean' ? !row[column] : row[column]);

  function request(row: Row, column: string, value: Cell) {
    ask = writable && row[writable.key] !== undefined ? { row, column, value } : null;
  }

  function confirm() {
    if (!ask || !writable) {
      return;
    }
    onwrite(ask.row[writable.key], ask.column, ask.value);
    ask = null;
  }

  function pick(row: Row, index: number) {
    selected = index;
    onrow(row);
  }
</script>

<section class="panel" data-testid="data-view" data-shape={result.shape} aria-label={result.title}>
  <header>
    <div class="titles">
      <h2>{result.title}</h2>
      {#if result.description}<p class="desc">{result.description}</p>{/if}
    </div>
    <span class="tag" data-testid="data-source">{result.source}{result.mode === ViewMode.Write ? ' · editable' : ' · read-only'}</span>
    {#if searchable && !result.error}
      <label class="search"><Search size={13} /><input type="search" placeholder="Search" bind:value={query} data-testid="data-search" /></label>
    {/if}
    <span class="meta" data-testid="data-updated">{result.rows.length} rows · {ago}</span>
    <button type="button" class="icon" class:spin={busy} title="Refresh" aria-label="Refresh" data-testid="data-refresh" onclick={onrefresh}><RefreshCw size={14} /></button>
    <button type="button" class="icon" title="Close" aria-label="Close" data-testid="data-close" onclick={onclose}><X size={14} /></button>
  </header>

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
          <article class="card" class:on={selected === i} data-testid="data-card" onclick={() => pick(row, i)} role="presentation">
            <div class="card-head">
              <strong>{text(row[result.show.title ?? ''])}</strong>
              {#if badge && editable(badge) && typeof row[badge] === 'boolean'}
                <button type="button" class="switch" role="switch" aria-checked={Boolean(row[badge])} aria-label={label(badge)} data-testid="data-toggle" onclick={(e) => (e.stopPropagation(), request(row, badge, flip(row, badge)))}><span class="knob"></span><span class="switch-text">{label(badge)}</span></button>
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
          <li class:on={selected === i}><button type="button" onclick={() => pick(row, i)}><strong>{text(row[result.show.title ?? ''])}</strong>{#if result.show.subtitle}<span class="sub">{text(row[result.show.subtitle])}</span>{/if}</button></li>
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
          </tr>
        </thead>
        <tbody>
          {#each shown as row, i (i)}
            <tr class:on={selected === i} data-testid="data-row" onclick={() => pick(row, i)}>
              {#each columns as column (column)}
                <td class:num={typeof row[column] === 'number'}>
                  {#if editable(column) && typeof row[column] === 'boolean'}
                    <button type="button" class="switch" role="switch" aria-checked={Boolean(row[column])} aria-label={label(column)} data-testid="data-toggle" onclick={(e) => (e.stopPropagation(), request(row, column, flip(row, column)))}><span class="knob"></span></button>
                  {:else}{text(row[column])}{/if}
                </td>
              {/each}
            </tr>
          {:else}
            <tr><td colspan={columns.length} class="empty">Nothing matches "{query}".</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>

  {#if ask && writable}
    <footer class="confirm" data-testid="data-confirm" role="alertdialog" aria-label="Confirm change">
      <span>Set <strong>{label(ask.column)}</strong> to <strong>{String(ask.value)}</strong> on {writable.table} where {writable.key} = <strong>{text(ask.row[writable.key])}</strong>. This writes to your database.</span>
      <button type="button" class="ghost" data-testid="data-cancel" onclick={() => (ask = null)}>Cancel</button>
      <button type="button" class="solid" data-testid="data-confirm-yes" onclick={confirm}>Confirm</button>
    </footer>
  {:else if note}
    <footer class="confirm bad" data-testid="data-note" role="alert"><span>{note}</span></footer>
  {/if}
</section>

<style>
  .panel {
    flex: none;
    height: 320px;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
    min-height: 40px;
    padding: 0 10px 0 14px;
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
    font-size: 13px;
    font-weight: 600;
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
    padding: 2px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    width: 130px;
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

  .body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 0;
    background: var(--ui-panel);
    border-bottom: 1px solid var(--ui-divider);
    text-align: left;
  }

  th button {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    padding: 8px 14px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-weight: 500;
    text-transform: capitalize;
    cursor: pointer;
  }

  th button:hover {
    color: var(--ui-text);
  }

  td {
    padding: 7px 14px;
    border-bottom: 1px solid var(--ui-divider);
    max-width: 320px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  tbody tr {
    cursor: pointer;
  }

  tbody tr:hover,
  tr.on {
    background: var(--ui-input);
  }

  tr.on {
    box-shadow: inset 2px 0 0 var(--ui-accent);
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 10px;
    padding: 12px 14px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-input);
    cursor: pointer;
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
    gap: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 11px;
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
    padding: 8px 14px;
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
    padding: 0 28px;
  }

  .value {
    font-size: 64px;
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
    padding: 8px 14px;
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
    padding: 16px 14px;
    color: var(--ui-text-3);
  }

  .error {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 14px;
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

  .confirm {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
    padding: 10px 14px;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-input);
  }

  .confirm span {
    flex: 1;
    color: var(--ui-text-2);
  }

  .confirm.bad span {
    color: #e5484d;
  }

  .ghost,
  .solid {
    height: 26px;
    padding: 0 12px;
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
</style>
