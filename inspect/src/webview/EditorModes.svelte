<script lang="ts">
  import Database from '@lucide/svelte/icons/database';
  import FileText from '@lucide/svelte/icons/file-text';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import { EDITOR_MODE_LABEL, EditorMode } from './editor-mode';

  const ICON = { [EditorMode.Design]: PenTool, [EditorMode.Content]: FileText, [EditorMode.Data]: Database };
  const MODES = Object.values(EditorMode);

  type Props = { mode: EditorMode; onmode: (mode: EditorMode) => void };

  let { mode, onmode }: Props = $props();
</script>

<div class="modes" role="radiogroup" aria-label="Editor mode" data-testid="editor-modes">
  {#each MODES as each (each)}
    {@const Icon = ICON[each]}
    <button type="button" role="radio" aria-checked={mode === each} class:on={mode === each} title={EDITOR_MODE_LABEL[each]} data-mode={each} data-testid={`${each}-mode`} onclick={() => onmode(each)}>
      <Icon size={14} />
      <span class="label">{EDITOR_MODE_LABEL[each]}</span>
    </button>
  {/each}
</div>

<style>
  .modes {
    --seg-h: 24px;
    display: flex;
    align-items: center;
    flex: none;
    gap: 2px;
    height: 28px;
    box-sizing: border-box;
    padding: 2px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .modes button {
    display: flex;
    align-items: center;
    gap: 5px;
    height: var(--seg-h);
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .modes button:hover {
    color: var(--ui-text);
  }

  .modes button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.06);
  }

  @container toolbar (max-width: 1100px) {
    .modes :global(.label) {
      display: none;
    }

    .modes button {
      padding: 0 8px;
    }
  }
</style>
