<script lang="ts">
  import Bot from '@lucide/svelte/icons/bot';
  import type { AgentPresent, Present } from '../../../packages/share-protocol/src/frame';
  import { personAvatar } from './avatars';

  type Props = { name: string; peers: Present[]; agents: AgentPresent[]; detail?: string };

  let { name, peers, agents, detail = '' }: Props = $props();

  const who = $derived(personAvatar(name, peers, agents));
</script>

<span class="byline" data-testid="byline">
  <span class="face" style={`--peer:${who.colour}`} data-agent={who.agent}>
    {#if who.agent}<Bot size={10} />{:else if who.image}<img src={who.image} alt="" referrerpolicy="no-referrer" />{:else}{who.initials}{/if}
  </span>
  <span class="name">{name}</span>
  {#if detail}<span class="detail">{detail}</span>{/if}
</span>

<style>
  .byline {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .face {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 16px;
    overflow: hidden;
    border-radius: var(--ui-radius-full);
    background: var(--peer);
    color: #fff;
    font-size: 8px;
    font-weight: 600;
  }

  .face img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .name {
    color: var(--ui-text-2);
    white-space: nowrap;
  }

  .detail {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
