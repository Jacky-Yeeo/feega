<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import Copy from '@lucide/svelte/icons/copy';
  import Hash from '@lucide/svelte/icons/hash';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import List from '@lucide/svelte/icons/list';
  import FileText from '@lucide/svelte/icons/file-text';
  import Search from '@lucide/svelte/icons/search';
  import Table2 from '@lucide/svelte/icons/table-2';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { Shape, type DataSummary } from '../host/data/data-model';
  import { CollectionKind, DataSection, pagesMatching, type CmsSelection } from './cms';
  import type { PageEntry } from './content-pages';
  import { groupViews } from './data-edit';
  import { DATA_VIEWS_DOCS_URL, copyPrompt } from './data-views';
  import { CopyState } from './share-view';
  import { PageStatus } from '../host/content/page-status';

  const ICON = { [Shape.Table]: Table2, [Shape.Cards]: LayoutGrid, [Shape.List]: List, [Shape.Number]: Hash, [Shape.Chart]: ChartColumn };

  type Props = { pages: PageEntry[]; views: DataSummary[]; dots?: Record<string, PageStatus>; selection: CmsSelection; data?: DataSection; onpage: (route: string) => void; onview: (id: string) => void; onlink: (url: string) => void };

  let { pages, views, dots = {}, selection, data = DataSection.Shown, onpage, onview, onlink }: Props = $props();

  let query = $state('');
  let copied = $state(CopyState.Idle);

  const groups = $derived(groupViews(views, query));
  const shownPages = $derived(pagesMatching(pages, query));
  const openView = $derived(selection.kind === CollectionKind.Data ? selection.id : null);
  const openPage = $derived(selection.kind === CollectionKind.Pages ? selection.route : null);
  const DOT_TITLE: Record<PageStatus, string> = { [PageStatus.Draft]: 'Has changes that are not live', [PageStatus.Published]: 'Every change is live' };
  const copy = () => copyPrompt((text) => (navigator.clipboard?.writeText(text) ?? Promise.resolve()), (state) => (copied = state));
</script>

<nav class="views" aria-label="Collections" data-testid="collections-bar">
  <label class="search"><Search size={13} /><input type="search" placeholder="Search" bind:value={query} data-testid="data-views-search" /></label>

  <div class="scroll">
    <section data-collection="pages">
      <h3>Pages</h3>
      <ul>
        {#each shownPages as page (page.route)}
          <li>
            <button type="button" class:on={openPage === page.route} disabled={!page.open} data-page={page.route} data-testid="collection-page" onclick={() => page.open && onpage(page.route)}>
              <FileText size={14} />
              <span class="title">{page.title}</span>
              {#if dots[page.route]}<span class="dot" data-status={dots[page.route]} data-testid="page-dot" title={DOT_TITLE[dots[page.route]]}></span>{/if}
            </button>
          </li>
        {:else}
          <li class="none">{pages.length ? `Nothing matches "${query}"` : 'No pages yet'}</li>
        {/each}
      </ul>
    </section>

    {#each groups as group (group.kind)}
      <section data-collection={group.kind}>
        <h3>{group.label}</h3>
        <ul>
          {#each group.views as view (view.id)}
            {@const Icon = ICON[view.shape]}
            <li>
              <button type="button" class:on={openView === view.id} data-testid="data-list-item" onclick={() => onview(view.id)}>
                {#if view.problem}<TriangleAlert size={14} class="warn" />{:else}<Icon size={14} />{/if}
                <span class="title">{view.title}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    {#if !views.length && data === DataSection.Shown}
      <section data-collection="empty">
        <h3>Data</h3>
        <p class="none" data-testid="data-none">No data yet. Copy the prompt below and ask your agent to connect your database, an API or files.</p>
      </section>
    {/if}
  </div>

  {#if data === DataSection.Shown}
    <footer>
      <button type="button" data-testid="data-copy-prompt" data-copy={copied} onclick={copy}><Copy size={13} />{copied === CopyState.Copied ? 'Copied' : 'Copy prompt for your agent'}</button>
      <button type="button" data-testid="data-docs" onclick={() => onlink(DATA_VIEWS_DOCS_URL)}><BookOpen size={13} />Read the docs</button>
    </footer>
  {/if}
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
    color: var(--ui-orange);
  }

  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    margin-left: auto;
    border-radius: var(--ui-radius-full);
  }

  .dot[data-status='draft'] {
    background: var(--ui-warning, #d9a400);
  }

  .dot[data-status='published'] {
    background: var(--ui-success, #2a9d4a);
  }

  .title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .none {
    margin: 0;
    padding: 6px 8px;
    color: var(--ui-text-3);
    list-style: none;
  }

  li button:disabled {
    opacity: 0.5;
    cursor: default;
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
