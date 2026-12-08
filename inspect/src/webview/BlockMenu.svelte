<script lang="ts">
  import Heading from '@lucide/svelte/icons/heading';
  import Image from '@lucide/svelte/icons/image';
  import List from '@lucide/svelte/icons/list';
  import Type from '@lucide/svelte/icons/type';
  import Video from '@lucide/svelte/icons/video';
  import { BLOCK_LABEL, BlockKind } from '../host/content/blocks';

  type Props = { x: number; y: number; kinds: BlockKind[]; title: string; onpick: (kind: BlockKind) => void; onclose: () => void };

  let { x, y, kinds, title, onpick, onclose }: Props = $props();

  const ICON = { [BlockKind.Text]: Type, [BlockKind.Heading]: Heading, [BlockKind.Image]: Image, [BlockKind.Video]: Video, [BlockKind.ListItem]: List };

  let root = $state<HTMLDivElement | null>(null);

  $effect(() => {
    root?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
  });

  function onKey(e: KeyboardEvent) {
    const rows = [...(root?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const move: Record<string, () => void> = {
      Escape: onclose,
      ArrowDown: () => rows[(at + 1) % rows.length]?.focus(),
      ArrowUp: () => rows[(at - 1 + rows.length) % rows.length]?.focus()
    };
    if (move[e.key]) {
      e.preventDefault();
      e.stopPropagation();
      move[e.key]();
    }
  }
</script>

<svelte:window onpointerdown={onclose} />

<div class="menu" role="menu" tabindex="-1" data-testid="block-menu" bind:this={root} style={`left:${x}px;top:${y}px`} onpointerdown={(e) => e.stopPropagation()} onkeydown={onKey}>
  <p class="title">{title}</p>
  {#each kinds as kind (kind)}
    {@const Icon = ICON[kind]}
    <button type="button" role="menuitem" data-block={kind} onclick={() => onpick(kind)}>
      <Icon size={14} />
      <span>{BLOCK_LABEL[kind]}</span>
    </button>
  {/each}
</div>

<style>
  .menu {
    position: absolute;
    z-index: 5;
    display: grid;
    gap: 1px;
    min-width: 168px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  .title {
    margin: 0;
    padding: 6px 8px 4px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  button {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button :global(svg) {
    color: var(--ui-text-2);
  }

  button:hover,
  button:focus-visible {
    background: var(--ui-input-hover);
    outline: 0;
  }
</style>
