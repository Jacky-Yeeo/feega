<script lang="ts">
  import type { DataSummary } from '../host/data/data-model';

  type Props = { views: DataSummary[]; open: string | null; onopen: (id: string) => void; onask: () => void };

  let { views, open, onopen, onask }: Props = $props();
</script>

<div class="views" data-testid="data-panel">
  {#if views.length}
    <ul>
      {#each views as view (view.id)}
        <li>
          <button type="button" class:on={open === view.id} data-testid="data-list-item" onclick={() => onopen(view.id)}>
            <strong>{view.title}</strong>
            <span class="meta">{view.shape} · {view.source}{view.mode === 'write' ? ' · editable' : ''}</span>
            {#if view.problem}<span class="problem">{view.problem}</span>{:else if view.description}<span class="desc">{view.description}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <div class="empty">
      <strong>Data views</strong>
      <p>Ask your agent to create a view of your data, such as orders or signups. It will appear here and in the Data menu.</p>
      <button type="button" class="link" onclick={onask}>Ask your agent</button>
    </div>
  {/if}
</div>

<style>
  .views {
    font-size: var(--ui-text-sm);
  }

  ul {
    margin: 0;
    padding: 6px;
    list-style: none;
  }

  li button {
    display: grid;
    gap: 2px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  li button:hover,
  li button.on {
    background: var(--ui-input);
  }

  .meta,
  .desc {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .problem {
    color: #e5484d;
    font-size: 11px;
  }

  .empty {
    display: grid;
    gap: 8px;
    justify-items: start;
    padding: 20px 16px;
  }

  .empty p {
    margin: 0;
    color: var(--ui-text-2);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    cursor: pointer;
  }
</style>
