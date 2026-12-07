<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import Copy from '@lucide/svelte/icons/copy';
  import Hash from '@lucide/svelte/icons/hash';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import List from '@lucide/svelte/icons/list';
  import Search from '@lucide/svelte/icons/search';
  import Table2 from '@lucide/svelte/icons/table-2';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { Shape, type DataSummary } from '../host/data/data-model';
  import { groupViews } from './data-edit';
  import { DATA_VIEWS_DOCS_URL, copyPrompt } from './data-views';
  import { CopyState } from './share-view';

  const ICON = { [Shape.Table]: Table2, [Shape.Cards]: LayoutGrid, [Shape.List]: List, [Shape.Number]: Hash, [Shape.Chart]: ChartColumn };

  type Props = { views: DataSummary[]; open: string | null; onopen: (id: string) => void; onlink: (url: string) => void };

  let { views, open, onopen, onlink }: Props = $props();

  let query = $state('');
  let copied = $state(CopyState.Idle);

  const groups = $derived(groupViews(views, query));
  const copy = () => copyPrompt((text) => (navigator.clipboard?.writeText(text) ?? Promise.resolve()), (state) => (copied = state));
</script>

<nav class="views" aria-label="Data views" data-testid="data-panel">
  {#if views.length}
    <label class="search"><Search size={13} /><input type="search" placeholder="Search views" bind:value={query} data-testid="data-views-search" /></label>
  {/if}

  <div class="scroll">
    {#each groups as group (group.kind)}
      <section>
        <h3>{group.label}</h3>
        <ul>
          {#each group.views as view (view.id)}
            {@const Icon = ICON[view.shape]}
            <li>
              <button type="button" class:on={open === view.id} data-testid="data-list-item" onclick={() => onopen(view.id)}>
                {#if view.problem}<TriangleAlert size={14} class="warn" />{:else}<Icon size={14} />{/if}
                <span class="title">{view.title}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {:else}
      <p class="none" data-testid="data-none">{views.length ? `Nothing matches "${query}"` : 'No views yet'}</p>
    {/each}
  </div>

  <footer>
    <button type="button" data-testid="data-copy-prompt" data-copy={copied} onclick={copy}><Copy size={13} />{copied === CopyState.Copied ? 'Copied' : 'Copy prompt for your agent'}</button>
    <button type="button" data-testid="data-docs" onclick={() => onlink(DATA_VIEWS_DOCS_URL)}><BookOpen size={13} />Read the docs</button>
  </footer>
</nav>

<style>
  .views {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    font-size: var(--ui-text-sm);
    color: var(--ui-text);
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    margin: 10px 10px 4px;
    padding: 0 10px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 6px 6px 10px;
  }

  h3 {
    margin: 10px 8px 4px;
    color: var(--ui-text-3);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li button,
  footer button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  li button {
    padding: 7px 8px;
  }

  li button:hover,
  footer button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  li button.on {
    background: var(--ui-input);
    color: var(--ui-text);
    box-shadow: inset 2px 0 0 var(--ui-accent);
  }

  li button :global(svg) {
    flex: none;
  }

  li button.on :global(svg) {
    color: var(--ui-accent);
  }

  li button :global(.warn) {
    color: #e5484d;
  }

  .title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .none {
    margin: 0;
    padding: 12px 8px;
    color: var(--ui-text-3);
  }

  footer {
    display: grid;
    gap: 2px;
    flex: none;
    padding: 8px 6px;
    border-top: 1px solid var(--ui-divider);
  }

  footer button {
    padding: 6px 8px;
    font-size: 11.5px;
    color: var(--ui-text-3);
  }
</style>
