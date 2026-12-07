<script lang="ts">
  import { Review, type ContentState } from '../host/content/content-state';
  import { ToHost, type Pick } from '../messages';
  import ChangedList from './ChangedList.svelte';
  import CopyButton from './CopyButton.svelte';
  import { fieldsAt } from './content-view';
  import { toHost } from './host';
  import { sourceText } from './page-bridge';
  import SectionHead from './SectionHead.svelte';
  import { builtInKey, isOpen } from './section-folds';

  type Props = { pick: Pick | null; content: ContentState | null; closed: string[]; ontoggle: (key: string) => void };

  let { pick, content, closed, ontoggle }: Props = $props();

  const key = builtInKey('Client editing');

  let group = $state('');
  let label = $state('');

  const at = $derived(pick ? sourceText(pick.source) : null);
  const declared = $derived(content && at ? fieldsAt(content.fields, at) : []);
  const groups = $derived([...new Set((content?.fields ?? []).map((f) => f.group))]);
  const changed = $derived(content?.changed ?? []);
  const merge = $derived(content?.branch ? `git merge ${content.branch}` : '');

  const make = () => at && (toHost({ kind: ToHost.ContentMake, at, label: label.trim() || undefined, group: group.trim() || undefined }), (label = ''));
</script>

{#if pick || changed.length}
  <section data-section="Client editing" data-testid="client-editing">
    <SectionHead title="Client editing" open={isOpen(closed, key)} ontoggle={() => ontoggle(key)} />
    {#if isOpen(closed, key)}
      {#if pick}
        {#if declared.length}
          <div class="row" data-testid="declared">
            <span class="label">Shared</span>
            <span class="value">{declared.map((f) => f.label).join(', ')}</span>
          </div>
        {:else}
          <div class="row">
            <span class="label">Group</span>
            <input class="text" type="text" list="content-groups" placeholder="Hero, Pricing…" aria-label="Group" data-field="content-group" bind:value={group} />
            <datalist id="content-groups">{#each groups as name (name)}<option value={name}></option>{/each}</datalist>
          </div>
          <div class="row">
            <span class="label">Label</span>
            <input class="text" type="text" placeholder="What the client sees" aria-label="Label" data-field="content-label" bind:value={label} onkeydown={(e) => e.key === 'Enter' && make()} />
          </div>
          <div class="row">
            <span class="label"></span>
            <button type="button" class="make" data-action="make-editable" onclick={make}>Make editable</button>
          </div>
        {/if}
      {/if}
      {#if changed.length}
        <div class="review" data-testid="content-review">
          <p class="title">{content?.review === Review.Sent ? 'Sent for review' : 'In progress'} · {changed.length} change{changed.length === 1 ? '' : 's'}</p>
          <ChangedList {changed} />
          {#if merge}
            <p class="merge"><code>{merge}</code><CopyButton text={merge} label="Copy merge command" testid="copy-merge" /></p>
          {/if}
        </div>
      {/if}
    {/if}
  </section>
{/if}

<style>
  section {
    --label-w: 72px;
    padding: 0 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  .row {
    display: grid;
    grid-template-columns: var(--label-w) minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    min-height: 28px;
    padding: 4px 12px;
  }

  .label {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .text {
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .text:hover {
    border-color: var(--ui-field-border-hover);
  }

  .make {
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  .review {
    display: grid;
    gap: 10px;
    padding: 8px 12px;
  }

  .title {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .merge {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--ui-text-xs);
  }

  code {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
