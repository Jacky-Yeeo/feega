<script lang="ts">
  import FileText from '@lucide/svelte/icons/file-text';
  import ContentOutline from './ContentOutline.svelte';
  import type { SidebarContext } from './content-sidebar';

  let { context }: { context: SidebarContext } = $props();
</script>

<ul class="pages" aria-label="Pages">
  {#each context.pages as page (page.route)}
    <li>
      <button type="button" class="page" class:current={page.current} disabled={!page.open} data-page={page.route} onclick={() => page.open && context.onpage(page.open)}>
        <FileText size={14} />
        <span class="title">{page.title}</span>
        <span class="route">{page.route}</span>
      </button>
    </li>
  {/each}
</ul>

{#if context.outline.length}
  <p class="label">On this page</p>
  <ContentOutline items={context.outline} locked={context.locked} onreveal={context.onreveal} />
{/if}

<style>
  .pages {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .page {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-md);
    text-align: left;
    cursor: pointer;
  }

  .page :global(svg) {
    flex: none;
    color: var(--ui-text-3);
  }

  .page:hover:not(:disabled) {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .page.current {
    background: color-mix(in srgb, var(--ui-accent) 14%, transparent);
    color: var(--ui-text);
    font-weight: 600;
  }

  .page:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .route {
    margin-left: auto;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .label {
    margin: 14px 0 4px;
    padding: 0 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }
</style>
