<script lang="ts">
  import type { AgentPresent, Present } from '../../../packages/share-protocol/src/frame';
  import Byline from './Byline.svelte';
  import { HISTORY_LABEL, agoOf, type HistoryRow } from './page-trail';

  type Props = { rows: HistoryRow[]; title: string; peers: Present[]; agents: AgentPresent[]; now: number };

  let { rows, title, peers, agents, now }: Props = $props();
</script>

<section class="history" data-testid="history-panel">
  <header>
    <h2>History</h2>
    <span class="scope">{title}</span>
  </header>
  <ul>
    {#each rows as row (row.key)}
      <li data-status={row.status} data-testid="history-row">
        <div class="top">
          <strong>{row.group} · {row.label}</strong>
          <span class="badge" data-badge={row.status}>{HISTORY_LABEL[row.status]}</span>
        </div>
        <Byline name={row.by} {peers} {agents} detail={agoOf(row.time, now)} />
        <p class="change"><span class="was">{row.was}</span><span class="arrow" aria-hidden="true">→</span><span class="now">{row.now}</span></p>
      </li>
    {:else}
      <li class="none">No changes on this page yet.</li>
    {/each}
  </ul>
</section>

<style>
  .history {
    display: grid;
    gap: 8px;
    padding: 12px 8px 8px;
  }

  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    padding: 0 8px;
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .scope {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  ul {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 4px;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
  }

  li:hover {
    background: var(--ui-input-hover);
  }

  li[data-status='reverted'] .now {
    text-decoration: line-through;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  strong {
    overflow: hidden;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .badge {
    flex: none;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
  }

  .badge[data-badge='published'] {
    background: color-mix(in srgb, var(--ui-success, #2a9d4a) 18%, transparent);
    color: var(--ui-success, #2a9d4a);
  }

  .badge[data-badge='draft'],
  .badge[data-badge='waiting'] {
    background: color-mix(in srgb, var(--ui-warning, #d9a400) 20%, transparent);
    color: var(--ui-warning, #d9a400);
  }

  .change {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    margin: 0;
    font-size: var(--ui-text-xs);
  }

  .was,
  .now {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .was {
    color: var(--ui-text-3);
  }

  .now {
    color: var(--ui-text);
  }

  .arrow {
    flex: none;
    color: var(--ui-text-3);
  }

  .none {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }
</style>
