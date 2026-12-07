<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import X from '@lucide/svelte/icons/x';
  import { PublishStatus, type PublishEntry } from '../host/content/content-state';
  import ChangedList from './ChangedList.svelte';
  import { STATUS_LABEL, type Notice } from './content-view';

  type Props = { entries: PublishEntry[]; notice: Notice | null; approving: boolean; onundo: (commit: string) => void; onapprove: (branch: string) => void; onreject: (branch: string) => void };

  let { entries, notice, approving, onundo, onapprove, onreject }: Props = $props();

  const timeOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

{#if entries.length}
  <section class="publish" data-testid="publish-list">
    {#if notice}
      <p class="live" data-testid="live-notice"><span class="pulse"></span><strong>{notice.title}</strong>{#if notice.detail}<span>{notice.detail}</span>{/if}</p>
    {/if}
    <ul aria-label="Publishing">
      {#each entries as entry (entry.id)}
        <li class="entry" data-status={entry.status} data-testid="publish-entry">
          <div class="head">
            <div class="what">
              <p class="text">{entry.text}</p>
              <p class="meta"><time>{timeOf(entry.time)}</time> · {entry.by}</p>
            </div>
            <span class="badge" data-badge={entry.status}>{STATUS_LABEL[entry.status]}</span>
          </div>
          {#if entry.status === PublishStatus.Waiting}
            {#if entry.note}<p class="note">“{entry.note}”</p>{/if}
            <details>
              <summary>{entry.fields.length} change{entry.fields.length === 1 ? '' : 's'}</summary>
              <ChangedList changed={entry.fields} />
            </details>
            {#if approving}
              <div class="actions">
                <button type="button" class="approve" data-action="approve" aria-label={`Approve: ${entry.text}`} onclick={() => onapprove(entry.branch!)}><Check size={13} />Approve</button>
                <button type="button" class="reject" data-action="reject" aria-label={`Reject: ${entry.text}`} onclick={() => onreject(entry.branch!)}><X size={13} />Reject</button>
              </div>
            {/if}
          {:else if entry.status === PublishStatus.Published}
            <div class="actions">
              <button type="button" class="undo" data-action="undo-publish" aria-label={`Undo publish: ${entry.text}`} onclick={() => onundo(entry.commit!)}><Undo2 size={13} />Undo publish</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .publish {
    display: grid;
    gap: 6px;
    padding: 4px 8px 8px;
  }

  ul {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .live {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin: 0 0 4px;
    padding: 8px 10px;
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    font-size: var(--ui-text-sm);
  }

  .live span:not(.pulse) {
    color: var(--ui-text-2);
  }

  .pulse {
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
  }

  .entry {
    display: grid;
    gap: 6px;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
  }

  .entry:hover {
    background: var(--ui-input-hover);
  }

  .entry[data-status='reverted'] .text {
    color: var(--ui-text-3);
    text-decoration: line-through;
  }

  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  .what {
    min-width: 0;
  }

  .text,
  .meta,
  .note {
    margin: 0;
  }

  .text {
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .note {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .badge {
    flex: none;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
  }

  .badge[data-badge='published'] {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .badge[data-badge='waiting'] {
    background: color-mix(in srgb, var(--ui-orange) 18%, transparent);
    color: var(--ui-orange);
  }

  summary {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  details :global(.changes) {
    margin-top: 8px;
  }

  .actions {
    display: flex;
    gap: 6px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  button:hover {
    color: var(--ui-text);
  }

  .approve {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-weight: 600;
  }

  .approve:hover {
    color: var(--ui-accent-ink);
  }
</style>
