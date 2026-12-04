<script lang="ts">
  import type { Pick } from '../messages';
  import { SectionView, rowsOf, sectionView } from './animations-section';
  import { curvePath } from './motion-curves';
  import MotionBar from './MotionBar.svelte';
  import { addMotion, allTracks, motion, openMotion } from './motion-state.svelte';
  import { sourceText } from './page-bridge';
  import SectionHead from './SectionHead.svelte';
  import { builtInKey, isOpen } from './section-folds';

  type Props = { pick: Pick; enabled: boolean; closed: string[]; ontoggle: (key: string) => void };

  let { pick, enabled, closed, ontoggle }: Props = $props();

  const THUMB_W = 36;
  const THUMB_H = 16;
  const THUMB_SAMPLES = 16;
  const key = builtInKey('Animations');

  const at = $derived(sourceText(pick.source));
  const rows = $derived(rowsOf(allTracks(), at));
  const here = $derived(motion.focus === at);
  const mine = $derived(rows.some((r) => r.id === motion.selected));
  const view = $derived(sectionView({ enabled, selected: true, timelineOpen: motion.open, rows }));

  function edit() {
    openMotion(true, at);
    motion.selected = rows.find((r) => r.id === motion.selected)?.id ?? rows[0]?.id ?? null;
    motion.stop = null;
  }
</script>

{#if view !== SectionView.Hidden}
  <section data-testid="animations">
    <SectionHead title="Animations" open={isOpen(closed, key)} ontoggle={() => ontoggle(key)} />
    {#if isOpen(closed, key)}
      {#if view === SectionView.Off}
        <button type="button" class="action" data-testid="add-animation" onclick={() => addMotion(at)}>Add animation</button>
      {:else if view === SectionView.Empty}
        <p class="empty" data-testid="animations-empty">No animations</p>
        <button type="button" class="action" data-testid="add-animation" onclick={() => addMotion(at)}>Add animation</button>
      {:else}
        <ul class="rows">
          {#each rows as row (row.id)}
            <li>
              <button type="button" class="row" class:on={motion.selected === row.id && view === SectionView.Editor} data-testid="animation-row" onclick={() => (motion.selected = row.id)}>
                <span class="name">{row.name}</span>
                <svg class="thumb" width={THUMB_W} height={THUMB_H} viewBox={`0 0 ${THUMB_W} ${THUMB_H}`} aria-hidden="true"><path d={curvePath(row.easing, THUMB_W, THUMB_H - 4, THUMB_SAMPLES)} transform="translate(0 2)" /></svg>
                <span class="meta">{row.duration} · {row.delay} · {row.iterations}</span>
              </button>
            </li>
          {/each}
        </ul>
        {#if !here}
          <button type="button" class="action" data-testid="edit-in-timeline" onclick={edit}>Edit in timeline</button>
        {:else}
          <button type="button" class="action" data-testid="close-timeline" onclick={() => openMotion(false)}>Close timeline</button>
        {/if}
        {#if view === SectionView.Editor && here && mine}<MotionBar />{/if}
      {/if}
    {/if}
  </section>
{/if}

<style>
  section {
    padding: 0 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .empty {
    margin: 0;
    padding: 4px 12px;
    color: var(--ui-text-3);
  }

  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'name thumb' 'meta thumb';
    align-items: center;
    gap: 0 8px;
    width: 100%;
    padding: 4px 12px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover,
  .row.on {
    background: var(--ui-input);
  }

  .name {
    grid-area: name;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    grid-area: meta;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .thumb {
    grid-area: thumb;
  }

  .thumb path {
    fill: none;
    stroke: #ffb020;
    stroke-width: 1.5;
  }

  .action {
    margin: 6px 12px 0;
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }
</style>
