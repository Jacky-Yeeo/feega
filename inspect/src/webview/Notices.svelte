<script lang="ts">
  import { fade } from 'svelte/transition';
  import CloseButton from './CloseButton.svelte';
  import type { WhatsNew } from '../host/whats-new';
  import type { FontChoice, MissingFont as Missing } from '../messages';
  import MissingFont from './MissingFont.svelte';
  import { NoticeKind, closeNotice, openNotices, peekOf, peekTotalPx, testIdOf } from './notice-stack';

  type Props = { font: Missing | null; fontProject: string[]; onreplace: (from: string, to: FontChoice) => void; onload: (family: string) => void; ondismissfont: (family: string) => void; whatsNew: WhatsNew | null; update: string | null; updateHow: string | null; askEmail: boolean; onlink: (url: string) => void; onemail: (email: string | null) => void };

  let { font, fontProject, onreplace, onload, ondismissfont, whatsNew, update, updateHow, askEmail, onlink, onemail }: Props = $props();

  const LEAVE_MS = 160;
  const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

  let closed = $state<ReadonlySet<NoticeKind>>(new Set());
  let email = $state('');
  let thanked = $state(false);
  let frontHeight = $state(0);

  const kinds = $derived(openNotices({ font, whatsNew, update, askEmail, closed }));
  const stackHeight = $derived(frontHeight + peekTotalPx(kinds.length));
  const leave = () => ({ duration: matchMedia(REDUCED_MOTION).matches ? 0 : LEAVE_MS });
  const close = (kind: NoticeKind) => (closed = closeNotice(closed, kind));

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onemail(email.trim());
    thanked = true;
  };
</script>

{#if kinds.length}
  <div class="stack" data-testid="notice-stack" style:top={`calc(100% - ${stackHeight}px)`} style:height={`${stackHeight}px`}>
    {#each kinds as kind, depth (kind)}
      {@const peek = peekOf(depth)}
      <div
        class="card"
        class:behind={depth > 0}
        data-testid={testIdOf(kind)}
        role="status"
        inert={depth > 0}
        style:--peek-y={`${peek.y}px`}
        style:--peek-scale={peek.scale}
        style:--front-height={`${frontHeight}px`}
        style:z-index={kinds.length - depth}
        out:fade={leave()}
        bind:clientHeight={() => 0, (h) => depth === 0 && (frontHeight = h)}
      >
        {#if kind === NoticeKind.Font && font}
          <div class="head"><MissingFont missing={font} project={fontProject} {onreplace} {onload} /><CloseButton onclose={() => ondismissfont(font.family)} /></div>
        {:else if kind === NoticeKind.Update}
          <div class="head"><b>Feega {update} is out</b><CloseButton onclose={() => close(kind)} /></div>
          {#if updateHow}<span class="muted">{updateHow}</span>{/if}
        {:else if kind === NoticeKind.WhatsNew && whatsNew}
          <div class="head"><b>New in Feega {whatsNew.version}</b><CloseButton onclose={() => close(kind)} /></div>
          <ul>
            {#each whatsNew.highlights as line (line)}<li>{line}</li>{/each}
          </ul>
          <button type="button" class="link" onclick={() => onlink(whatsNew.url)}>Full changelog</button>
        {:else if thanked}
          <div class="head"><span>Thanks. Updates will reach you.</span><CloseButton onclose={() => close(kind)} /></div>
        {:else}
          <div class="head"><b>Get Feega updates?</b><CloseButton onclose={() => onemail(null)} /></div>
          <form onsubmit={submit}>
            <input type="email" required placeholder="you@example.com" aria-label="Email" bind:value={email} />
            <button type="submit" class="send">Send</button>
          </form>
          <span class="muted">No account needed.</span>
        {/if}
      </div>
    {/each}
  </div>
{/if}

<style>
  .stack {
    position: sticky;
    z-index: 3;
    margin: 0 8px 8px;
    transition: height 200ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .card {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    box-sizing: border-box;
    transform: translateY(var(--peek-y)) scale(var(--peek-scale));
    transform-origin: bottom center;
    transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: var(--ui-radius-md);
    background: linear-gradient(var(--ui-float), var(--ui-float)), var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .card.behind {
    height: var(--front-height);
    overflow: hidden;
  }

  .card.behind > :global(*) {
    visibility: hidden;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .head b {
    font-weight: 500;
  }

  ul {
    margin: 0;
    padding-left: 16px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .muted {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .link {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  form {
    display: flex;
    gap: 6px;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .send {
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  @media (prefers-reduced-motion: reduce) {
    .stack,
    .card {
      transition: none;
    }
  }
</style>
