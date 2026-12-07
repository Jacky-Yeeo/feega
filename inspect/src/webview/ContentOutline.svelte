<script lang="ts">
  import Heading from '@lucide/svelte/icons/heading';
  import Image from '@lucide/svelte/icons/image';
  import Lock from '@lucide/svelte/icons/lock';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Type from '@lucide/svelte/icons/type';
  import type { Source } from '../messages';
  import { LOCKED_TIP, OutlineKind, outlineKey, type OutlineItem } from './content-outline';

  type Props = { items: OutlineItem[]; locked: Record<string, boolean>; onreveal: (source: Source) => void };

  let { items, locked, onreveal }: Props = $props();

  const ICON = { [OutlineKind.Heading]: Heading, [OutlineKind.Text]: Type, [OutlineKind.Media]: Image, [OutlineKind.Action]: MousePointerClick };
  const INDENT_PX = 12;
</script>

<ul class="rows" aria-label="Page outline" data-testid="content-outline">
  {#each items as item, i (`${outlineKey(item)}:${i}`)}
    {@const Icon = ICON[item.kind]}
    {@const shut = locked[outlineKey(item)] === true}
    <li>
      <button type="button" class="row" class:heading={item.kind === OutlineKind.Heading} class:locked={shut} title={shut ? LOCKED_TIP : undefined} data-outline={item.kind} data-locked={shut} style={`padding-left:${8 + item.depth * INDENT_PX}px`} onclick={() => onreveal(item.source)}>
        <Icon size={13} />
        <span>{item.label}</span>
        {#if shut}<Lock size={12} />{/if}
      </button>
    </li>
  {/each}
</ul>

<style>
  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    height: 26px;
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

  .row.locked {
    color: var(--ui-text-3);
  }

  .row.locked :global(svg:last-child) {
    margin-left: auto;
  }

  .row:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
