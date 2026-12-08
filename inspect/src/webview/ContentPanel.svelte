<script lang="ts">
  import Send from '@lucide/svelte/icons/send';
  import type { ContentState } from '../host/content/content-state';
  import ChangedList from './ChangedList.svelte';
  import ContentField from './ContentField.svelte';
  import CopyButton from './CopyButton.svelte';
  import PublishList from './PublishList.svelte';
  import ScheduleBox from './ScheduleBox.svelte';
  import { SendState, afterSend, groupsOf, liveNotice, sendState, type Outcome } from './content-view';

  type Props = {
    content: ContentState | null;
    title: string;
    drafts: Record<string, string>;
    outcomes: Record<string, Outcome>;
    active: string | null;
    site: string;
    note: string;
    merge?: string;
    onfocus: (id: string) => void;
    ondraft: (id: string, value: string) => void;
    oncommit: (id: string, value: string) => void;
    onnote: (value: string) => void;
    onsend: () => void;
    onschedule?: (runAt: string) => void;
    onundo?: (commit: string) => void;
  };

  let { content, title, drafts, outcomes, active, site, note, merge = '', onfocus, ondraft, oncommit, onnote, onsend, onschedule = () => undefined, onundo = () => undefined }: Props = $props();

  const fields = $derived(content?.fields ?? []);
  const groups = $derived(groupsOf(fields));
  const sending = $derived(content ? sendState(content) : SendState.Nothing);
</script>

<aside class="panel" data-testid="content-panel">
  <header>
    <h1>{title}</h1>
    {#if content?.team}
      <p class="status" data-testid="content-team">Drafts are shared with your team. Nothing goes live until you publish.</p>
    {:else if content?.branch}
      <p class="status" data-testid="content-status"><span class="dot" class:sent={sending === SendState.Sent}></span>{sending === SendState.Sent ? 'Sent for review' : 'Draft, not live yet'}</p>
    {:else}
      <p class="status">Changes wait for your agency before going live.</p>
    {/if}
  </header>

  <div class="body">
    {#if content && !fields.length}
      {#each content.problems as problem (problem)}<p class="empty">{problem}</p>{/each}
    {/if}
    {#each groups as group (group.name)}
      <section data-group={group.name}>
        <h2>{group.name}</h2>
        {#each group.fields as field (field.id)}
          <ContentField {field} draft={drafts[field.id] ?? field.value} outcome={outcomes[field.id]} active={active === field.id} {site} onfocus={() => onfocus(field.id)} ondraft={(value) => ondraft(field.id, value)} oncommit={(value) => oncommit(field.id, value)} />
        {/each}
      </section>
    {/each}
  </div>

  {#if content}
    <footer>
      {#if content.entries.length}
        <PublishList entries={content.entries} notice={liveNotice(content)} approving={false} {onundo} onapprove={() => undefined} onreject={() => undefined} />
      {/if}
      {#if content.changed.length}
        <details open={sending === SendState.Sent}>
          <summary>{content.changed.length} change{content.changed.length === 1 ? '' : 's'}</summary>
          <ChangedList changed={content.changed} />
        </details>
      {/if}
      {#if merge}
        <p class="merge"><code>{merge}</code><CopyButton text={merge} label="Copy merge command" testid="copy-merge" /></p>
      {/if}
      {#if sending === SendState.Sent}
        <p class="sent" data-testid="content-sent">{afterSend(content)}</p>
      {:else}
        <input class="note" type="text" placeholder="Add a note for your agency" value={note} oninput={(e) => onnote(e.currentTarget.value)} disabled={sending === SendState.Nothing} />
        <button type="button" class="send" data-action="publish" disabled={sending !== SendState.Ready} onclick={onsend}><Send size={14} />Publish</button>
        {#if content.team}<ScheduleBox disabled={sending !== SendState.Ready} onschedule={onschedule} />{/if}
      {/if}
    </footer>
  {/if}
</aside>

<style>
  .panel {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
  }

  header {
    padding: 20px 20px 12px;
  }

  h1 {
    margin: 0 0 4px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .dot.sent {
    background: var(--ui-accent);
  }

  .body {
    padding: 0 20px 16px;
    overflow-y: auto;
  }

  section {
    padding: 14px 0 6px;
    border-top: 1px solid var(--ui-divider);
  }

  section:first-child {
    border-top: 0;
  }

  h2 {
    margin: 0 0 6px;
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .empty {
    color: var(--ui-text-2);
    font-size: var(--ui-text-md);
    line-height: 1.5;
  }

  footer {
    display: grid;
    gap: 10px;
    padding: 14px 20px 20px;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  summary {
    margin-bottom: 8px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .note {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
  }

  .note:disabled {
    opacity: 0.5;
  }

  .send {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 36px;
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

  .sent {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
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
