<script lang="ts">
  import type { FieldView } from '../host/content/content-state';
  import type { Pick } from '../messages';
  import { AREA_SLOT, fieldsAt } from './content-view';
  import { sourceText } from './page-bridge';

  type Rect = Pick['rect'];

  type Props = {
    fields: FieldView[];
    rects: Record<string, Rect | null>;
    active: string | null;
    scale?: number;
    at: (x: number, y: number) => Promise<Pick | null>;
    onreveal: (id: string) => void;
    onmiss: () => void;
  };

  let { fields, rects, active, scale = 1, at, onreveal, onmiss }: Props = $props();

  let hovered = $state<string | null>(null);
  let measuring = false;

  const areas = $derived([...new Set(fields.map((f) => f.at))]);
  const activeField = $derived(fields.find((f) => f.id === active));
  const selectedRect = $derived(activeField ? (rects[AREA_SLOT + activeField.at] ?? null) : null);
  const hoverRect = $derived(hovered && hovered !== activeField?.at ? (rects[AREA_SLOT + hovered] ?? null) : null);

  const box = (r: Rect) => `left:${r.x * scale}px;top:${r.y * scale}px;width:${r.width * scale}px;height:${r.height * scale}px`;

  async function hitOf(e: MouseEvent) {
    const hit = await at(e.offsetX / scale, e.offsetY / scale);

    return hit ? sourceText(hit.source) : null;
  }

  async function over(e: PointerEvent) {
    if (measuring) {
      return;
    }
    measuring = true;
    const source = await hitOf(e);
    measuring = false;
    hovered = source && fieldsAt(fields, source).length ? source : null;
  }

  async function press(e: MouseEvent) {
    const source = await hitOf(e);
    const found = source ? fieldsAt(fields, source) : [];
    found.length ? onreveal(found[0].id) : onmiss();
  }
</script>

<div class="overlay" role="presentation" data-testid="content-overlay" onpointermove={over} onpointerleave={() => (hovered = null)} onclick={press}>
  {#each areas as source (source)}
    {@const rect = rects[AREA_SLOT + source]}
    {#if rect}<div class="area" data-area={source} style={box(rect)}></div>{/if}
  {/each}
  {#if hoverRect}<div class="area hover" data-testid="hover-outline" style={box(hoverRect)}></div>{/if}
  {#if selectedRect && activeField}<div class="area picked" data-testid="selected-outline" style={box(selectedRect)}><span class="chip">{activeField.label}</span></div>{/if}
</div>

<style>
  .overlay {
    position: absolute;
    inset: 0;
    cursor: pointer;
  }

  .area {
    position: absolute;
    border-radius: var(--ui-radius-sm);
    outline: 1px dashed color-mix(in srgb, var(--ui-accent) 55%, transparent);
    outline-offset: 2px;
    pointer-events: none;
    transition: outline-color var(--ui-dur-fast);
  }

  .area.hover {
    outline: 2px solid color-mix(in srgb, var(--ui-accent) 70%, transparent);
    background: color-mix(in srgb, var(--ui-accent) 8%, transparent);
  }

  .area.picked {
    outline: 2px solid var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
  }

  .chip {
    position: absolute;
    bottom: 100%;
    left: -2px;
    margin-bottom: 6px;
    padding: 2px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
  }
</style>
