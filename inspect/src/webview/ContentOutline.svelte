<script lang="ts">
  import Heading from '@lucide/svelte/icons/heading';
  import Image from '@lucide/svelte/icons/image';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Send from '@lucide/svelte/icons/send';
  import Type from '@lucide/svelte/icons/type';
  import type { ContentState } from '../host/content/content-state';
  import type { Source } from '../messages';
  import { OutlineKind, type OutlineItem } from './content-outline';
  import { SendState, sendState } from './content-view';

  type Props = { items: OutlineItem[]; changes: number; content: ContentState | null; onreveal: (source: Source) => void; onchanges: () => void; onsend: () => void };

  let { items, changes, content, onreveal, onchanges, onsend }: Props = $props();

  const ICON = { [OutlineKind.Heading]: Heading, [OutlineKind.Text]: Type, [OutlineKind.Media]: Image, [OutlineKind.Action]: MousePointerClick };
  const INDENT_PX = 14;

  const reviewing = $derived(Boolean(content?.fields.length));
  const sending = $derived(content ? sendState(content) : SendState.Nothing);
</script>

<aside class="panel" data-testid="content-outline">
  <header>
    <h1>Content</h1>
    <p>Click any text on the page and type. Hover a block and press + to add one below.</p>
  </header>

  <ul class="rows" aria-label="Page outline">
    {#each items as item, i (`${item.source.file}:${item.source.line}:${item.source.col}:${i}`)}
      {@const Icon = ICON[item.kind]}
      <li>
        <button type="button" class="row" class:heading={item.kind === OutlineKind.Heading} data-outline={item.kind} style={`padding-left:${8 + item.depth * INDENT_PX}px`} onclick={() => onreveal(item.source)}>
          <Icon size={13} />
          <span>{item.label}</span>
        </button>
      </li>
    {:else}
      <li class="empty">Nothing to edit on this page yet.</li>
    {/each}
  </ul>

  <footer>
    <button type="button" class="changes" data-testid="content-changes-link" onclick={onchanges}>{changes} change{changes === 1 ? '' : 's'}</button>
    {#if reviewing}
      <button type="button" class="send" data-action="send-for-review" disabled={sending !== SendState.Ready} onclick={onsend}><Send size={14} />{sending === SendState.Sent ? 'Sent for review' : 'Send for review'}</button>
    {/if}
  </footer>
</aside>

<style>
  .panel {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-height: 0;
    height: 100%;
  }

  header {
    padding: 16px 16px 8px;
  }

  h1 {
    margin: 0 0 4px;
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  header p {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.45;
  }

  .rows {
    margin: 0;
    padding: 4px 8px 12px;
    overflow-y: auto;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    height: 28px;
    padding-right: 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .row span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row :global(svg) {
    flex: none;
    color: var(--ui-text-3);
  }

  .row.heading {
    color: var(--ui-text);
    font-weight: 600;
  }

  .row:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .empty {
    padding: 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  footer {
    display: grid;
    gap: 8px;
    padding: 12px 16px 16px;
    border-top: 1px solid var(--ui-divider);
  }

  .changes {
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .send {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 32px;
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
</style>
