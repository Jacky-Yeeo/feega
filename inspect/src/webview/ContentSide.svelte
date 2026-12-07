<script lang="ts">
  import Send from '@lucide/svelte/icons/send';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { Role } from './content-chrome';
  import type { ContentState } from '../host/content/content-state';
  import type { PublishPolicy } from '../host/content/publish-policy';
  import type { Entry } from './content-changes';
  import { liveNotice } from './content-view';
  import type { AgentPresent, Present } from '../../../packages/share-protocol/src/frame';
  import HistoryPanel from './HistoryPanel.svelte';
  import type { HistoryRow } from './page-trail';
  import PublishList from './PublishList.svelte';
  import PublishSettings from './PublishSettings.svelte';

  type Props = {
    entries: Entry[];
    content: ContentState | null;
    role: Role;
    finish: string | null;
    finishReady: boolean;
    finished: boolean;
    onundo: (id: number) => void;
    onfinish: () => void;
    onagent: () => void;
    onpublishundo: (commit: string) => void;
    onapprove: (branch: string) => void;
    onreject: (branch: string) => void;
    onpolicy: (policy: PublishPolicy) => void;
    ondeploy: (branch: string) => void;
    history?: HistoryRow[];
    scope?: string;
    peers?: Present[];
    agents?: AgentPresent[];
  };

  let { entries, content, role, finish, finishReady, finished, onundo, onfinish, onagent, onpublishundo, onapprove, onreject, onpolicy, ondeploy, history = [], scope = '', peers = [], agents = [] }: Props = $props();

  const published = $derived(content?.entries ?? []);
  const count = $derived(entries.length + published.length);

  const timeOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

<aside class="side" data-testid="content-side">
  <header>
    <h1>Changes</h1>
    <span class="count">{count}</span>
  </header>

  <ul class="list" aria-label="Changes">
    {#each entries as entry (entry.id)}
      <li class="entry" data-testid="change-entry">
        <div>
          <p>{entry.text}</p>
          <time>{timeOf(entry.time)}</time>
        </div>
        {#if entry.done}
          <span class="written" data-testid="change-written">Written</span>
        {:else}
          <button type="button" class="undo" aria-label={`Undo: ${entry.text}`} onclick={() => onundo(entry.id)}><Undo2 size={13} />Undo</button>
        {/if}
      </li>
    {:else}
      {#if !published.length}<li class="none">Nothing changed yet.</li>{/if}
    {/each}
    {#if content && published.length}
      <li class="published"><PublishList entries={published} notice={liveNotice(content)} approving={role === Role.Agency} onundo={onpublishundo} {onapprove} {onreject} /></li>
    {/if}
    {#if content && history.length}
      <li class="published"><HistoryPanel rows={history} title={scope} {peers} {agents} now={Date.now()} /></li>
    {/if}
  </ul>

  <footer>
    {#if finish}
      <button type="button" class="finish" data-action="finish" disabled={!finishReady} onclick={onfinish}><Send size={14} />{finished ? 'Sent for review' : finish}</button>
    {/if}
    {#if role === Role.Agency && content && content.fields.length}
      <PublishSettings policy={content.policy} deploy={content.deploy} onchange={onpolicy} {ondeploy} />
    {/if}
    <div class="help" data-testid="content-help">
      <strong>How it works</strong>
      <p>Edit in the form or click any text in the preview. Data changes are written once you confirm them.</p>
    </div>
    {#if role === Role.Agency}
      <button type="button" class="agent" data-action="ask-agent" onclick={onagent}><Sparkles size={13} />Ask the agent</button>
    {/if}
  </footer>
</aside>

<style>
  .written {
    align-self: center;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
  }

  .side {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: 100%;
    min-height: 0;
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 16px 16px 8px;
  }

  h1 {
    margin: 0;
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .count {
    min-width: 18px;
    padding: 0 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 18px;
    text-align: center;
  }

  .list {
    margin: 0;
    padding: 4px 8px;
    overflow-y: auto;
    list-style: none;
  }

  .entry {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
  }

  .entry:hover {
    background: var(--ui-input-hover);
  }

  .entry p {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  time {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .undo {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .undo:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .published {
    margin: 0 -8px;
  }

  .none {
    padding: 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  footer {
    display: grid;
    gap: 10px;
    padding: 12px 16px 16px;
    border-top: 1px solid var(--ui-divider);
  }

  .finish {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 34px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-md);
    font-weight: 600;
    cursor: pointer;
  }

  .finish:disabled {
    background: var(--ui-input);
    color: var(--ui-text-3);
    cursor: not-allowed;
  }

  .help {
    padding: 10px 12px;
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
  }

  .help strong {
    font-size: var(--ui-text-sm);
  }

  .help p {
    margin: 4px 0 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.45;
  }

  .agent {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 26px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .agent:hover {
    color: var(--ui-text);
  }
</style>
