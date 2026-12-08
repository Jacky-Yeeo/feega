<script lang="ts">
  import ImageUp from '@lucide/svelte/icons/image-up';
  import Lock from '@lucide/svelte/icons/lock';
  import type { AgentPresent, Present } from '../../../packages/share-protocol/src/frame';
  import Byline from './Byline.svelte';
  import { LOCKED_TIP } from './content-outline';
  import { FormKind, Patch, type FormItem, type FormSection } from './page-form';
  import { HISTORY_LABEL, agoOf, type Trail } from './page-trail';

  type Props = {
    title: string;
    lead?: string;
    sections: FormSection[];
    base: string;
    ready: boolean;
    uploads: boolean;
    onset: (item: FormItem, value: string) => void;
    onsrc: (item: FormItem, value: string) => void;
    onalt: (item: FormItem, value: string) => void;
    onupload: (item: FormItem, file: File) => void;
    trailOf?: (item: FormItem) => Trail | null;
    peers?: Present[];
    agents?: AgentPresent[];
    now?: number;
    ontyping?: (item: FormItem, value: string) => void;
    onpicture?: (item: FormItem, src: string) => void;
  };

  let { title, lead = 'Edit the text and pictures of this page. Changes save as a draft until you Publish.', sections, base, ready, uploads, onset, onsrc, onalt, onupload, trailOf = () => null, peers = [], agents = [], now = Date.now(), ontyping = () => undefined, onpicture = () => undefined }: Props = $props();

  let drafts = $state<Record<string, string>>({});
  let choosing = $state<string | null>(null);
  let dropping = $state<string | null>(null);
  let pickers = $state<Record<string, HTMLInputElement | null>>({});
  let picked = $state<Record<string, { from: string; src: string }>>({});

  const pictureOf = (item: FormItem) => (picked[item.key]?.from === item.value ? picked[item.key].src : preview(item.value));
  const typing = (item: FormItem, value: string) => {
    drafts[item.key] = value;
    item.patch === Patch.Text && ontyping(item, value);
  };
  const showPicture = (item: FormItem, src: string) => {
    picked[item.key] = { from: item.value, src };
    onpicture(item, src);
  };

  const shown = (item: FormItem) => drafts[item.key] ?? item.value;
  const finish = (item: FormItem, value: string) => {
    delete drafts[item.key];
    value !== item.value && onset(item, value);
  };
  const preview = (src: string) => (/^(https?:|data:|blob:)/.test(src) ? src : `${base}${src}`);

  function chosen(item: FormItem, e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    file && upload(item, file);
  }

  function upload(item: FormItem, file: File) {
    showPicture(item, URL.createObjectURL(file));
    onupload(item, file);
  }

  function dropped(item: FormItem, e: DragEvent) {
    e.preventDefault();
    dropping = null;
    const file = e.dataTransfer?.files[0];
    file && upload(item, file);
  }

  function keyed(item: FormItem, e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur());
    e.key === 'Escape' && ((e.currentTarget.value = item.value), delete drafts[item.key], item.patch === Patch.Text && ontyping(item, item.value), e.currentTarget.blur());
  }
</script>

<div class="form" data-testid="page-form">
  <header>
    <h2>{title}</h2>
    <p>{lead}</p>
  </header>

  {#each sections as section (section.title)}
    <section data-section={section.title}>
      <h3>{section.title}</h3>
      {#each section.items as item (item.key)}
        <div class="pf-field" class:locked={item.locked} data-field-at={item.at}>
          <div class="head">
            <label for={`pf-${item.key}`}>{item.label}</label>
            {#if item.locked}<span class="lock" title={item.lockNote ?? LOCKED_TIP}><Lock size={10} />{item.lockNote ?? LOCKED_TIP}</span>{/if}
          </div>
          {#if trailOf(item)}
            {@const trail = trailOf(item)!}
            <p class="trail" data-testid="field-trail" data-status={trail.status}><Byline name={trail.by} {peers} {agents} detail={`${agoOf(trail.time, now)}${trail.time ? ' · ' : ''}${HISTORY_LABEL[trail.status]}`} /></p>
          {/if}

          {#if item.kind === FormKind.Image}
            <div class="picture" class:over={dropping === item.key} role="group" aria-label={item.label} ondragover={(e) => uploads && !item.locked && (e.preventDefault(), (dropping = item.key))} ondragleave={() => (dropping = null)} ondrop={(e) => uploads && !item.locked && dropped(item, e)}>
              {#if item.value}<img src={pictureOf(item)} alt={item.alt ?? ''} />{:else}<div class="blank"></div>{/if}
              {#if !item.locked}
                <div class="actions">
                  <button type="button" data-action="replace" aria-expanded={choosing === item.key} onclick={() => (choosing = choosing === item.key ? null : item.key)}>Replace</button>
                  {#if uploads}
                    <input class="file" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml" bind:this={pickers[item.key]} data-testid="form-file" onchange={(e) => chosen(item, e)} />
                    <button type="button" data-action="upload" onclick={() => pickers[item.key]?.click()}><ImageUp size={12} />Upload</button>
                    <span class="hint">or drop a file here</span>
                  {/if}
                </div>
              {/if}
            </div>
            {#if choosing === item.key}
              <div class="choices" data-testid="form-choices">
                {#each item.choices ?? [] as choice (choice)}
                  <button type="button" class="choice" class:chosen={choice === item.value} data-choice={choice} title={choice} onclick={() => ((choosing = null), showPicture(item, preview(choice)), onsrc(item, choice))}><img src={preview(choice)} alt={choice} /></button>
                {:else}
                  <span class="hint">No pictures in the project yet. Upload one.</span>
                {/each}
              </div>
            {/if}
            {#if !item.locked && item.alt !== undefined}
              <input id={`pf-${item.key}`} class="input" type="text" placeholder="Describe the picture" value={item.alt} aria-label="Alt text" data-testid="form-alt" onchange={(e) => onalt(item, e.currentTarget.value)} />
            {/if}
          {:else if item.kind === FormKind.Video}
            <input id={`pf-${item.key}`} class="input" type="text" disabled={item.locked} value={shown(item)} placeholder="Paste a video address" oninput={(e) => (drafts[item.key] = e.currentTarget.value)} onblur={(e) => (delete drafts[item.key], e.currentTarget.value !== item.value && onsrc(item, e.currentTarget.value))} onkeydown={(e) => keyed(item, e)} />
          {:else if item.kind === FormKind.Long}
            <textarea id={`pf-${item.key}`} class="input" rows="4" disabled={item.locked} value={shown(item)} oninput={(e) => typing(item, e.currentTarget.value)} onblur={(e) => finish(item, e.currentTarget.value)}></textarea>
          {:else}
            <input id={`pf-${item.key}`} class="input" type="text" disabled={item.locked} value={shown(item)} oninput={(e) => typing(item, e.currentTarget.value)} onblur={(e) => finish(item, e.currentTarget.value)} onkeydown={(e) => keyed(item, e)} />
          {/if}
        </div>
      {/each}
    </section>
  {:else}
    <p class="empty" data-testid="form-empty">{ready ? 'Nothing on this page can be edited here yet.' : 'Reading the page…'}</p>
  {/each}
</div>

<style>
  .trail {
    margin: 0 0 4px;
  }

  .form {
    display: grid;
    align-content: start;
    gap: 6px;
    max-width: 680px;
    margin: 0 auto;
    padding: 28px 32px 48px;
    box-sizing: border-box;
  }

  header {
    margin-bottom: 8px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  header p {
    margin: 0;
    color: var(--ui-text-3);
  }

  section {
    display: grid;
    gap: 14px;
    padding: 18px 0 8px;
    border-top: 1px solid var(--ui-divider);
  }

  h3 {
    margin: 0;
    color: var(--ui-text-3);
    overflow: visible;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    white-space: normal;
  }

  .pf-field {
    display: grid;
    gap: 6px;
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

  .lock {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .input {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
    outline: 0;
  }

  textarea.input {
    resize: vertical;
    line-height: 1.45;
  }

  .input:focus {
    border-color: var(--ui-accent);
  }

  .input:disabled {
    background: none;
    border-style: dashed;
    color: var(--ui-text-2);
    cursor: not-allowed;
  }

  .picture {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px;
    border: 1px dashed var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
  }

  .picture.over {
    border-color: var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 8%, transparent);
  }

  .picture img,
  .blank {
    flex: none;
    width: 112px;
    height: 72px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    object-fit: cover;
  }

  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .actions button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .actions button:hover {
    background: var(--ui-input-hover);
  }

  .file {
    display: none;
  }

  .hint {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 8px;
  }

  .choice {
    padding: 0;
    border: 2px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: none;
    cursor: pointer;
    overflow: hidden;
  }

  .choice.chosen {
    border-color: var(--ui-accent);
  }

  .choice img {
    display: block;
    width: 100%;
    height: 56px;
    object-fit: cover;
  }

  .empty {
    margin: 20px 0;
    color: var(--ui-text-3);
  }
</style>
