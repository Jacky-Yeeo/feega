<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Database from '@lucide/svelte/icons/database';
  import FileText from '@lucide/svelte/icons/file-text';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import type { DataSummary } from '../host/data/data-model';
  import { DATA_VIEWS_DOCS_URL, copyPrompt } from './data-views';
  import { EDITOR_MODE_LABEL, EditorMode } from './editor-mode';
  import { CopyState } from './share-view';

  const ICON = { [EditorMode.Design]: PenTool, [EditorMode.Content]: FileText, [EditorMode.Data]: Database };
  const PLAIN = [EditorMode.Design, EditorMode.Content];

  type Props = { mode: EditorMode; views: DataSummary[]; open: string | null; onmode: (mode: EditorMode) => void; onview: (id: string) => void; onlink: (url: string) => void };

  let { mode, views, open, onmode, onview, onlink }: Props = $props();

  let copied = $state(CopyState.Idle);
  const copy = () => copyPrompt((text) => (navigator.clipboard?.writeText(text) ?? Promise.resolve()), (state) => (copied = state));
</script>

<div class="modes" role="radiogroup" aria-label="Editor mode" data-testid="editor-modes">
  {#each PLAIN as each (each)}
    {@const Icon = ICON[each]}
    <button type="button" role="radio" aria-checked={mode === each} class:on={mode === each} title={EDITOR_MODE_LABEL[each]} data-mode={each} onclick={() => onmode(each)}>
      <Icon size={14} />
      <span class="label">{EDITOR_MODE_LABEL[each]}</span>
    </button>
  {/each}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="seg" title="Data views" data-mode={EditorMode.Data} data-on={mode === EditorMode.Data} data-testid="data-mode">
      <Database size={14} />
      <span class="label">{EDITOR_MODE_LABEL[EditorMode.Data]}</span>
      <ChevronDown size={11} />
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu data-menu" sideOffset={6} align="start" aria-label="Data views">
        {#each views as view (view.id)}
          <DropdownMenu.Item class="dropdown-item view-item" data-testid="data-view-item" data-on={open === view.id} onSelect={() => onview(view.id)}>
            <span class="view-title">{view.title}</span>
            <span class="view-meta">{view.problem ? 'needs fixing' : `${view.shape} · ${view.source}`}</span>
          </DropdownMenu.Item>
        {:else}
          <p class="none" data-testid="data-none">No views yet</p>
        {/each}
        <DropdownMenu.Separator class="dropdown-separator" />
        <DropdownMenu.Item class="dropdown-item" data-testid="data-ask" onSelect={() => onmode(EditorMode.Data)}>Ask your agent to create one</DropdownMenu.Item>
        <DropdownMenu.Item class="dropdown-item" closeOnSelect={false} data-testid="data-copy-prompt" data-copy={copied} onSelect={copy}>{copied === CopyState.Copied ? 'Copied' : 'Copy prompt for your agent'}</DropdownMenu.Item>
        <DropdownMenu.Item class="dropdown-item" data-testid="data-docs" onSelect={() => onlink(DATA_VIEWS_DOCS_URL)}>Read the docs</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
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

  .modes :global(button),
  .modes :global(.seg) {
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

  .modes :global(button:hover),
  .modes :global(.seg:hover) {
    color: var(--ui-text);
  }

  .modes :global(button.on),
  .modes :global(.seg[data-on='true']) {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.06);
  }

  :global(.view-item) {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 24px;
    min-width: 280px;
    white-space: nowrap;
  }

  :global(.view-item[data-on='true'] .view-title) {
    color: var(--ui-accent);
  }

  :global(.view-meta) {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .none {
    margin: 0;
    padding: 6px 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  @container toolbar (max-width: 1100px) {
    .modes :global(.label) {
      display: none;
    }

    .modes :global(button),
    .modes :global(.seg) {
      padding: 0 8px;
    }
  }
</style>
