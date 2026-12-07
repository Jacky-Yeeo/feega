<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { SIDEBAR_SECTIONS, type SidebarContext, type SidebarSection } from './content-sidebar';

  let { context }: { context: SidebarContext } = $props();

  let closed = $state<SidebarSection[]>([]);

  const toggle = (id: SidebarSection) => (closed = closed.includes(id) ? closed.filter((c) => c !== id) : [...closed, id]);
</script>

<nav class="sidebar" data-testid="content-sidebar" aria-label="Your site">
  {#each SIDEBAR_SECTIONS as section (section.id)}
    {@const Body = section.body}
    {@const shut = closed.includes(section.id)}
    <section>
      <button type="button" class="head" aria-expanded={!shut} data-section={section.id} onclick={() => toggle(section.id)}>
        {#if shut}<ChevronRight size={13} />{:else}<ChevronDown size={13} />{/if}{section.label}
      </button>
      {#if !shut}<Body {context} />{/if}
    </section>
  {/each}
</nav>

<style>
  .sidebar {
    display: grid;
    align-content: start;
    gap: 6px;
    height: 100%;
    padding: 12px 8px;
    overflow-y: auto;
    box-sizing: border-box;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    height: 26px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    letter-spacing: 0.02em;
    cursor: pointer;
  }

  .head:hover {
    color: var(--ui-text);
  }
</style>
