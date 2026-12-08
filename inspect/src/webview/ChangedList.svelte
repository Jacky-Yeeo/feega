<script lang="ts">
  import type { ChangedField } from '../host/content/content-state';
  import { FieldType } from '../host/content/field-types';

  let { changed }: { changed: ChangedField[] } = $props();

  const shown = (change: ChangedField, value: string) => (change.type === FieldType.Image ? value.split('/').pop() : value);
</script>

<ul class="changes" data-testid="content-changes">
  {#each changed as change (change.id)}
    <li data-change={change.id}>
      <span class="where">{change.group} · {change.label}{#if change.by} · {change.by}{#if change.time}, {new Date(change.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{/if}{/if}</span>
      <span class="was">{shown(change, change.was)}</span>
      <span class="now">{shown(change, change.now)}</span>
    </li>
  {/each}
</ul>

<style>
  .changes {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--ui-text-sm);
  }

  li {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .where {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .was,
  .now {
    overflow: hidden;
    padding-left: 8px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .was {
    border-left: 2px solid var(--ui-orange);
    color: var(--ui-text-2);
    text-decoration: line-through;
  }

  .now {
    border-left: 2px solid var(--ui-accent);
  }
</style>
