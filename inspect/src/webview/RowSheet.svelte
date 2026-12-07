<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import Lock from '@lucide/svelte/icons/lock';
  import MonitorUp from '@lucide/svelte/icons/monitor-up';
  import X from '@lucide/svelte/icons/x';
  import { ColumnType, type Cell } from '../host/data/data-model';
  import { inputOf } from '../host/data/column-types';
  import { label, text } from './data-view';
  import { RowInput, type RowField } from './row-fields';

  type Props = {
    title: string;
    position: string;
    fields: RowField[];
    valueOf: (column: string) => Cell;
    changed: (column: string) => boolean;
    problem: (column: string) => string | null;
    count: number;
    confirming: boolean;
    table: string | null;
    blocked: boolean;
    first: boolean;
    last: boolean;
    onedit: (column: string, value: Cell) => void;
    onprev: () => void;
    onnext: () => void;
    onclose: () => void;
    onsave: () => void;
    onconfirm: () => void;
    onback: () => void;
    onshow: (() => void) | null;
  };

  let { title, position, fields, valueOf, changed, problem, count, confirming, table, blocked, first, last, onedit, onprev, onnext, onclose, onsave, onconfirm, onback, onshow }: Props = $props();

  const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
  const raw = (value: Cell) => (value === null || value === undefined ? '' : String(value));
  const typed = (field: RowField, event: Event) => onedit(field.column, inputOf(field.type, (event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value));
</script>

<aside class="sheet" data-testid="data-sheet" aria-label="Row details">
  <header>
    <h3>{title}</h3>
    <span class="where">{position}</span>
    <button type="button" class="icon" title="Previous row (↑)" aria-label="Previous row" data-testid="data-sheet-prev" disabled={first} onclick={onprev}><ChevronUp size={14} /></button>
    <button type="button" class="icon" title="Next row (↓)" aria-label="Next row" data-testid="data-sheet-next" disabled={last} onclick={onnext}><ChevronDown size={14} /></button>
    <button type="button" class="icon" title="Close (Esc)" aria-label="Close" data-testid="data-sheet-close" onclick={onclose}><X size={14} /></button>
  </header>

  <div class="fields">
    {#each fields as field (field.column)}
      {@const value = valueOf(field.column)}
      {@const issue = problem(field.column)}
      <div class="row-field" data-column={field.column}>
        <label class="name" for={`row-${field.column}`}>{label(field.column)}{#if !field.editable}<Lock size={10} />{/if}</label>
        {#if field.input === RowInput.Switch}
          <button type="button" id={`row-${field.column}`} class="switch" role="switch" aria-checked={Boolean(value)} disabled={!field.editable} data-testid="data-toggle" onclick={() => onedit(field.column, !value)}><span class="knob"></span><span class="state">{value ? 'Yes' : 'No'}</span></button>
        {:else if field.input === RowInput.Area || field.input === RowInput.Code}
          <textarea id={`row-${field.column}`} class="input" class:code={field.input === RowInput.Code} class:changed={changed(field.column)} class:bad={Boolean(issue)} rows={field.input === RowInput.Code ? 6 : 5} disabled={!field.editable} data-testid="data-cell-input" onchange={(e) => typed(field, e)}>{raw(value)}</textarea>
        {:else}
          {#if field.input === RowInput.Image && raw(value)}<img class="thumb" src={raw(value)} alt="" />{/if}
          <input id={`row-${field.column}`} class="input" class:changed={changed(field.column)} class:bad={Boolean(issue)} class:num={field.input === RowInput.Number} type={field.input === RowInput.Date && DATE_ONLY.test(raw(value)) ? 'date' : 'text'} inputmode={field.input === RowInput.Number ? 'decimal' : undefined} placeholder={field.type === ColumnType.Date ? 'YYYY-MM-DD' : ''} value={field.editable ? raw(value) : text(value)} disabled={!field.editable} data-testid="data-cell-input" onchange={(e) => typed(field, e)} />
        {/if}
        {#if issue}<span class="error" data-testid="data-cell-error">{label(field.column)} {issue}</span>{/if}
      </div>
    {/each}
  </div>

  <footer>
    {#if confirming}
      <p class="ask" data-testid="data-confirm" role="alertdialog">Write <strong>{count} {count === 1 ? 'change' : 'changes'}</strong>{#if table} to <strong>{table}</strong>{/if}. This writes to your database.</p>
      <div class="buttons">
        <button type="button" class="ghost" data-testid="data-cancel" onclick={onback}>Back</button>
        <button type="button" class="solid" data-testid="data-confirm-yes" onclick={onconfirm}>Confirm</button>
      </div>
    {:else}
      {#if onshow}<button type="button" class="ghost wide" data-testid="data-show" onclick={onshow}><MonitorUp size={13} />Show on page</button>{/if}
      {#if table}
        <div class="buttons">
          <button type="button" class="ghost" data-testid="data-discard" onclick={onclose}>Cancel</button>
          <button type="button" class="solid" data-testid="data-save" disabled={!count || blocked} onclick={onsave}>Save{count ? ` ${count}` : ''}</button>
        </div>
      {/if}
    {/if}
  </footer>
</aside>

<style>
  .sheet {
    display: flex;
    flex-direction: column;
    flex: none;
    width: 380px;
    height: 100%;
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  header {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: none;
    min-height: 48px;
    padding: 0 10px 0 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  h3 {
    margin: 0;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 600;
  }

  .where {
    margin-right: 4px;
    color: var(--ui-text-3);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover:not(:disabled) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .icon:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .fields {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 16px 20px;
  }

  .row-field {
    display: grid;
    gap: 6px;
    margin-bottom: 16px;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 5px;
    color: var(--ui-text-3);
    font-size: 11px;
    text-transform: capitalize;
  }

  .input {
    box-sizing: border-box;
    width: 100%;
    padding: 7px 10px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    outline: 0;
  }

  textarea.input {
    resize: vertical;
    line-height: 1.45;
  }

  .input.code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
  }

  .input.num {
    font-variant-numeric: tabular-nums;
  }

  .input:focus {
    border-color: var(--ui-accent);
  }

  .input:disabled {
    background: none;
    color: var(--ui-text-2);
    border-style: dashed;
    cursor: not-allowed;
  }

  .input.changed {
    border-color: color-mix(in srgb, var(--ui-accent) 60%, transparent);
    background: color-mix(in srgb, var(--ui-accent) 10%, transparent);
  }

  .input.bad {
    border-color: var(--ui-orange);
  }

  .thumb {
    width: 100%;
    max-height: 140px;
    border-radius: var(--ui-radius-sm);
    border: 1px solid var(--ui-divider);
    object-fit: cover;
  }

  .error {
    color: var(--ui-orange);
    font-size: 11px;
  }

  .switch {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .switch:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .knob {
    position: relative;
    width: 28px;
    height: 16px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
    transition: background 0.15s;
  }

  .knob::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }

  .switch[aria-checked='true'] .knob {
    background: var(--ui-accent);
  }

  .switch[aria-checked='true'] .knob::after {
    transform: translateX(12px);
  }

  footer {
    display: grid;
    gap: 10px;
    flex: none;
    padding: 12px 20px;
    border-top: 1px solid var(--ui-divider);
  }

  .ask {
    margin: 0;
    color: var(--ui-text-2);
    line-height: 1.45;
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .ghost,
  .solid {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    font: inherit;
    cursor: pointer;
  }

  .ghost {
    background: var(--ui-divider);
    color: var(--ui-text);
  }

  .ghost.wide {
    width: 100%;
  }

  .solid {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .solid:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
</style>
