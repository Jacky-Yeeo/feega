<script lang="ts">
  import type { Present } from '../../../packages/share-protocol/src/frame';
  import type { ViewState } from '../../../packages/share-protocol/src/view';
  import { avatarsOf, type Avatar } from './avatars';

  let { peers, me, onjump, oninvite }: { peers: Present[]; me: Avatar; onjump: (target: { selection?: string; view?: ViewState }) => void; oninvite?: () => void } = $props();

  const view = $derived(avatarsOf(peers));

  function pick(avatar: Avatar) {
    if (avatar.selection || avatar.view) {
      onjump({ selection: avatar.selection, view: avatar.view });
    }
  }
</script>

<div class="avatars" data-testid="peer-avatars">
    <span class="avatar self" style={`--peer:${me.colour}`} data-tip={me.title} aria-label={me.title} data-testid="self-avatar">{me.initials}</span>
    {#each view.shown as avatar (avatar.userId)}
      <button type="button" class="avatar" class:jump={!!(avatar.selection || avatar.view)} style={`--peer:${avatar.colour}`} data-tip={avatar.title} aria-label={avatar.title} data-testid="peer-avatar" onclick={() => pick(avatar)}>{#if avatar.image}<img src={avatar.image} alt="" referrerpolicy="no-referrer" />{:else}{avatar.initials}{/if}</button>
    {/each}
    {#if view.more}<span class="avatar more" data-testid="peer-more">+{view.more}</span>{/if}
    {#if oninvite}<button type="button" class="avatar invite" data-tip="Invite people" aria-label="Invite people" data-testid="peer-invite" onclick={oninvite}>+</button>{/if}
  </div>

<style>
  .avatars {
    display: flex;
    flex: none;
    align-items: center;
    padding-left: 6px;
  }

  .avatar {
    position: relative;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin-left: -6px;
    padding: 0;
    border: 0;
    box-shadow: 0 0 0 2px var(--ui-panel);
    border-radius: 50%;
    background: var(--peer, var(--ui-input));
    color: #fff;
    font: inherit;
    font-size: 10px;
    font-weight: 600;
    cursor: default;
  }

  .avatar img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
  }

  .avatar.jump {
    cursor: pointer;
  }

  .avatar.invite {
    margin-left: 4px;
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ui-text) 35%, transparent);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .avatar.invite:hover {
    border-color: var(--ui-accent);
    color: var(--ui-accent);
  }

  .avatar.more {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .avatar[data-tip]:hover::after {
    content: attr(data-tip);
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    z-index: 10;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
    pointer-events: none;
  }
</style>
