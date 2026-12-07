<script lang="ts">
  import Upload from '@lucide/svelte/icons/upload';

  type Props = { x: number; y: number; tag: string; src: string; alt: string; choices: string[]; base: string; onsrc: (value: string) => void; onalt: (value: string) => void; onupload: (file: File) => void; onclose: () => void };

  let { x, y, tag, src, alt, choices, base, onsrc, onalt, onupload, onclose }: Props = $props();

  const isImage = $derived(tag === 'img');
  let link = $state('');
  let altText = $state('');
  let picker = $state<HTMLInputElement | null>(null);

  $effect(() => {
    altText = alt;
  });

  function chosen(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    file && onupload(file);
  }

  function submit(e: KeyboardEvent, act: () => void) {
    if (e.key === 'Enter') {
      e.preventDefault();
      act();
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onpointerdown={onclose} />

<div class="popover" role="dialog" aria-label={isImage ? 'Replace image' : 'Replace video'} tabindex="-1" data-testid="media-popover" style={`left:${x}px;top:${y}px`} onpointerdown={(e) => e.stopPropagation()}>
  <p class="title">{isImage ? 'Replace image' : 'Replace video'}</p>
  {#if choices.length && isImage}
    <div class="grid" data-testid="media-choices">
      {#each choices as choice (choice)}
        <button type="button" class="choice" class:current={choice === src} data-choice={choice} title="Use this image" onclick={() => onsrc(choice)}>
          <img src={`${base}${choice}`} alt="" />
        </button>
      {/each}
    </div>
  {/if}
  <label class="row">
    <span>Web address</span>
    <input type="text" data-testid="media-url" placeholder={isImage ? 'Paste an image address' : 'Paste a video address'} bind:value={link} onkeydown={(e) => submit(e, () => link.trim() && onsrc(link.trim()))} />
  </label>
  {#if isImage}
    <input bind:this={picker} class="file" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml" data-testid="media-file" onchange={chosen} />
    <button type="button" class="upload" data-action="upload" onclick={() => picker?.click()}><Upload size={13} />Upload an image</button>
  {/if}
  {#if isImage}
    <label class="row">
      <span>Alt text</span>
      <input type="text" data-testid="media-alt" placeholder="Describe the picture" bind:value={altText} onkeydown={(e) => submit(e, () => onalt(altText))} onblur={() => altText !== alt && onalt(altText)} />
    </label>
  {/if}
</div>

<style>
  .popover {
    position: absolute;
    z-index: 5;
    display: grid;
    gap: 10px;
    width: 280px;
    padding: 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .title {
    margin: 0;
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }

  .choice {
    aspect-ratio: 4 / 3;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    cursor: pointer;
  }

  .choice img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .choice:hover {
    outline: 2px solid color-mix(in srgb, var(--ui-accent) 60%, transparent);
  }

  .choice.current {
    outline: 2px solid var(--ui-accent);
  }

  .row {
    display: grid;
    gap: 4px;
    color: var(--ui-text-2);
  }

  input {
    box-sizing: border-box;
    width: 100%;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
  }

  input:focus {
    border-color: var(--ui-accent);
    outline: 0;
  }

  .upload {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 28px;
    border: 1px dashed var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .upload:hover {
    border-color: var(--ui-accent);
    color: var(--ui-text);
  }

  .file {
    display: none;
  }
</style>
