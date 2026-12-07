<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ImageUp from '@lucide/svelte/icons/image-up';
  import type { FieldView } from '../host/content/content-state';
  import { Input } from '../host/content/field-types';
  import { SavedMark, savedMark, type Outcome } from './content-view';

  type Props = { field: FieldView; draft: string; outcome: Outcome | undefined; active: boolean; site: string; onfocus: () => void; ondraft: (value: string) => void; oncommit: (value: string) => void };

  let { field, draft, outcome, active, site, onfocus, ondraft, oncommit }: Props = $props();

  let choosing = $state(false);

  const mark = $derived(savedMark(outcome));
  const left = $derived(field.max ? field.max - draft.length : null);
  const preview = (path: string) => new URL(path, site).href;
  const commit = (value: string) => value !== field.value && oncommit(value);
  const pick = (path: string) => ((choosing = false), ondraft(path), oncommit(path));
</script>

<div class="cfield" class:active data-field={field.id}>
  <div class="head">
    <label for={`f-${field.id}`}>{field.label}</label>
    {#if mark === SavedMark.Saved}<span class="saved" data-testid="saved"><Check size={12} />Saved</span>{/if}
    {#if left !== null && left < 8 && field.input !== Input.Image}<span class="left" class:over={left < 0}>{left}</span>{/if}
  </div>

  {#if field.input === Input.Area}
    <textarea id={`f-${field.id}`} rows="3" value={draft} onfocus={onfocus} oninput={(e) => ondraft(e.currentTarget.value)} onblur={(e) => commit(e.currentTarget.value)}></textarea>
  {:else if field.input === Input.Image}
    <div class="picture">
      <img src={preview(draft)} alt="" />
      <div class="actions">
        <button type="button" data-action="change-picture" aria-expanded={choosing} onfocus={onfocus} onclick={() => ((choosing = !choosing), onfocus())}>Change picture</button>
        <button type="button" class="upload" disabled title="Uploading new pictures comes next"><ImageUp size={12} />Upload</button>
      </div>
    </div>
    {#if choosing}
      <div class="choices" data-testid="picture-choices">
        {#each field.choices ?? [] as choice (choice)}
          <button type="button" class="choice" class:chosen={choice === draft} data-choice={choice} title={choice} onclick={() => pick(choice)}><img src={preview(choice)} alt={choice} /></button>
        {/each}
      </div>
    {/if}
  {:else}
    <input id={`f-${field.id}`} type={field.input === Input.Url ? 'url' : 'text'} value={draft} onfocus={onfocus} oninput={(e) => ondraft(e.currentTarget.value)} onblur={(e) => commit(e.currentTarget.value)} onkeydown={(e) => e.key === 'Enter' && commit(e.currentTarget.value)} />
  {/if}

  {#if mark === SavedMark.Refused && outcome && !outcome.ok}<p class="refused" role="alert">{outcome.reason}</p>{/if}
  {#if field.problem}<p class="refused">{field.problem}</p>{/if}
</div>

<style>
  .cfield {
    display: grid;
    gap: 6px;
    padding: 4px 0;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  label {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .cfield.active label {
    color: var(--ui-text);
  }

  .saved {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin-left: auto;
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
  }

  .left {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .left.over {
    color: var(--ui-orange);
  }

  input,
  textarea {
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

  textarea {
    resize: vertical;
  }

  input:hover,
  textarea:hover {
    border-color: var(--ui-field-border-hover);
  }

  input:focus,
  textarea:focus {
    outline: 2px solid var(--ui-accent);
    outline-offset: -1px;
  }

  .picture {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .picture img {
    width: 72px;
    height: 50px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    object-fit: cover;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .actions button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .actions button:hover:not(:disabled) {
    border-color: var(--ui-field-border-hover);
  }

  .actions button:disabled {
    color: var(--ui-text-3);
    cursor: not-allowed;
  }

  .choices {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .choice {
    padding: 0;
    overflow: hidden;
    border: 2px solid transparent;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    cursor: pointer;
  }

  .choice img {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 11;
    object-fit: cover;
  }

  .choice.chosen {
    border-color: var(--ui-accent);
  }

  .refused {
    margin: 0;
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }
</style>
