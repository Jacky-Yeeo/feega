<script lang="ts">
  import Code from '@lucide/svelte/icons/code';
  import Plus from '@lucide/svelte/icons/plus';
  import { MediaAttribute as Attribute, Placement, type MediaAttribute, type Placement as PlacementKind, type Probe } from '../host/content/agency-types';
  import { BlockKind, blockOptions } from '../host/content/blocks';
  import { Editability, isContentTag } from '../host/content/editability';
  import type { Pick, Source } from '../messages';
  import BlockMenu from './BlockMenu.svelte';
  import { sourceOf } from './content-view';
  import MediaPopover from './MediaPopover.svelte';
  import { sourceText } from './page-bridge';

  type Rect = Pick['rect'];
  type EditTarget = { x: number; y: number } | { source: Source };
  type Open = { source: string; tag: string; rect: Rect };
  type Menu = { source: string; kinds: BlockKind[]; x: number; y: number; placement: PlacementKind; title: string };
  type Media = { source: string; probe: Probe; rect: Rect };

  type Props = {
    scale: number;
    base: string;
    editing: boolean;
    writing: Rect | null;
    focusing: string | null;
    slash: string | null;
    at: (x: number, y: number) => Promise<Pick | null>;
    again: (source: Source) => Promise<Pick | null>;
    probe: (source: string, instances: number) => Promise<Probe>;
    onedit: (target: EditTarget, source: Source) => void;
    oninsert: (source: string, block: BlockKind, placement: PlacementKind) => void;
    onmedia: (source: string, attribute: MediaAttribute, value: string) => void;
    ondone: () => void;
  };

  let { scale, base, editing, writing, focusing, slash, at, again, probe, onedit, oninsert, onmedia, ondone }: Props = $props();

  const HINT_MS = 2600;
  const FIND_TRIES = 14;
  const FIND_WAIT_MS = 120;
  const GUTTER = 36;
  const HANDLE = 22;
  const MENU_GAP = 6;
  const STRIP_ECHO_MS = 500;

  let root = $state<HTMLDivElement | null>(null);
  let hovered = $state<Open | null>(null);
  let hint = $state<{ text: string; rect: Rect } | null>(null);
  let menu = $state<Menu | null>(null);
  let media = $state<Media | null>(null);
  let hintTimer: ReturnType<typeof setTimeout> | undefined;
  let measuring = false;
  let strippedAt = 0;

  const box = (r: Rect) => `left:${r.x * scale}px;top:${r.y * scale}px;width:${r.width * scale}px;height:${r.height * scale}px`;
  const handleAt = (r: Rect) => `left:${Math.max(4, r.x * scale - HANDLE - 6)}px;top:${r.y * scale + Math.min(4, (r.height * scale - HANDLE) / 2)}px`;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

  function pageAt(e: MouseEvent) {
    const bounds = root!.getBoundingClientRect();

    return { x: (e.clientX - bounds.left) / scale, y: (e.clientY - bounds.top) / scale };
  }

  const inGutter = (r: Rect, x: number, y: number) => x >= r.x - GUTTER / scale && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

  async function over(e: PointerEvent) {
    if (measuring || e.target !== root) {
      return;
    }
    const { x, y } = pageAt(e);
    if (hovered && inGutter(hovered.rect, x, y)) {
      return;
    }
    measuring = true;
    const hit = await at(x, y);
    measuring = false;
    hovered = hit && isContentTag(hit.tag) ? { source: sourceText(hit.source), tag: hit.tag, rect: hit.rect } : null;
  }

  const strips = (r: Rect) => [
    `left:0;top:0;right:0;height:${r.y * scale}px`,
    `left:0;top:${(r.y + r.height) * scale}px;right:0;bottom:0`,
    `left:0;top:${r.y * scale}px;width:${r.x * scale}px;height:${r.height * scale}px`,
    `left:${(r.x + r.width) * scale}px;top:${r.y * scale}px;right:0;height:${r.height * scale}px`
  ];

  function say(text: string, rect: Rect) {
    clearTimeout(hintTimer);
    hint = { text, rect };
    hintTimer = setTimeout(() => (hint = null), HINT_MS);
  }

  function closeAll() {
    menu = null;
    media = null;
    hint = null;
  }

  function openMedia(source: string, found: Probe, rect: Rect) {
    media = { source, probe: found, rect };
  }

  const REACTIONS: Record<Editability, (source: string, found: Probe, pick: Pick, target: EditTarget) => void> = {
    [Editability.Text]: (_source, _found, pick, target) => onedit(target, pick.source),
    [Editability.Media]: (source, found, pick) => openMedia(source, found, pick.rect),
    [Editability.CodeText]: (_source, found, pick) => say(found.hint ?? '', pick.rect),
    [Editability.CodeMedia]: (_source, found, pick) => say(found.hint ?? '', pick.rect),
    [Editability.Formatted]: (_source, found, pick) => say(found.hint ?? '', pick.rect),
    [Editability.None]: () => undefined
  };

  async function press(e: MouseEvent) {
    if (e.target === root && Date.now() - strippedAt > STRIP_ECHO_MS) {
      await pressAt(pageAt(e));
    }
  }

  async function pressStrip(e: PointerEvent) {
    strippedAt = Date.now();
    await pressAt(pageAt(e));
  }

  async function pressAt({ x, y }: { x: number; y: number }) {
    closeAll();
    const hit = await at(x, y);
    if (!hit || !isContentTag(hit.tag)) {
      return;
    }
    const source = sourceText(hit.source);
    const found = await probe(source, hit.instances);
    REACTIONS[found.editability](source, found, hit, { x, y });
  }

  function openAdd(open: Open) {
    const kinds = blockOptions(open.tag);
    menu = { source: open.source, kinds, x: Math.max(4, open.rect.x * scale - HANDLE - 6), y: (open.rect.y + open.rect.height) * scale + MENU_GAP, placement: Placement.After, title: 'Add below' };
  }

  function pickKind(kind: BlockKind) {
    if (!menu) {
      return;
    }
    oninsert(menu.source, kind, menu.placement);
    menu = null;
  }

  async function found(source: string): Promise<Pick | null> {
    for (let tries = 0; tries < FIND_TRIES; tries++) {
      const pick = await again(sourceOf(source));
      if (pick) {
        return pick;
      }
      await wait(FIND_WAIT_MS);
    }

    return null;
  }

  async function begin(source: string) {
    const pick = await found(source);
    if (pick) {
      const result = await probe(source, 1);
      REACTIONS[result.editability](source, result, pick, { source: pick.source });
    }
    ondone();
  }

  async function openSlash(source: string) {
    const pick = await found(source);
    if (pick) {
      menu = { source, kinds: blockOptions(pick.tag), x: Math.max(4, pick.rect.x * scale), y: (pick.rect.y + pick.rect.height) * scale + MENU_GAP, placement: Placement.Replace, title: 'Turn into' };
    }
    ondone();
  }

  $effect(() => {
    if (focusing) {
      void begin(focusing);
    }
  });

  $effect(() => {
    if (slash) {
      void openSlash(slash);
    }
  });

</script>

<div bind:this={root} class="editor" class:writing={editing} role="presentation" data-testid="content-editor" onpointermove={over} onpointerleave={() => (hovered = null)} onclick={press}>
  {#if hovered && !editing}
    <div class="outline" data-testid="hover-outline" style={box(hovered.rect)}></div>
    {#if blockOptions(hovered.tag).length}
      <button type="button" class="handle" data-testid="add-handle" aria-label="Add a block below" style={handleAt(hovered.rect)} onclick={() => hovered && openAdd(hovered)}><Plus size={14} /></button>
    {/if}
  {/if}
  {#if writing}
    <div class="outline writing-ring" data-testid="writing-outline" style={box(writing)}></div>
    {#each strips(writing) as strip (strip)}<div class="strip" role="presentation" style={strip} onpointerdown={pressStrip}></div>{/each}
  {/if}
  {#if hint}
    <div class="hint" role="status" data-testid="content-hint" style={`left:${hint.rect.x * scale}px;top:${Math.max(4, hint.rect.y * scale - 34)}px`}><Code size={13} />{hint.text}</div>
  {/if}
  {#if menu}
    <BlockMenu x={menu.x} y={menu.y} kinds={menu.kinds} title={menu.title} onpick={pickKind} onclose={() => (menu = null)} />
  {/if}
  {#if media}
    <MediaPopover x={Math.max(4, media.rect.x * scale)} y={(media.rect.y + media.rect.height) * scale + MENU_GAP} tag={media.probe.tag} src={media.probe.src ?? ''} alt={media.probe.alt ?? ''} choices={media.probe.choices ?? []} {base} onsrc={(value) => (onmedia(media!.source, Attribute.Src, value), (media = null))} onalt={(value) => (onmedia(media!.source, Attribute.Alt, value), (media = null))} onclose={() => (media = null)} />
  {/if}
</div>

<style>
  .editor {
    position: absolute;
    inset: 0;
    cursor: text;
  }

  .editor.writing {
    pointer-events: none;
  }

  .outline {
    position: absolute;
    border-radius: var(--ui-radius-sm);
    outline: 1.5px solid color-mix(in srgb, var(--ui-accent) 55%, transparent);
    outline-offset: 2px;
    pointer-events: none;
  }

  .outline.writing-ring {
    outline: 2px solid var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 7%, transparent);
  }

  .handle {
    position: absolute;
    z-index: 4;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
    cursor: pointer;
  }

  .handle:hover {
    filter: brightness(1.1);
  }

  .hint {
    position: absolute;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 9px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 6px 18px rgb(0 0 0 / 0.25);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    pointer-events: none;
  }

  .hint :global(svg) {
    color: var(--ui-orange);
  }

  .strip {
    position: absolute;
    pointer-events: auto;
    cursor: default;
  }
</style>
