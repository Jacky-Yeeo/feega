<script lang="ts">
  const PEERS = [
    { name: 'Sara', side: 'left' },
    { name: 'Luca', side: 'right' }
  ];
</script>

<div class="hero" data-testid="share-hero" aria-hidden="true">
  <span class="target"></span>
  {#each PEERS as peer (peer.name)}
    <span class="peer {peer.side}" data-testid="share-peer">
      <svg viewBox="0 0 16 16"><path d="M2 1.5 13.5 7 8 8.3 5.8 14z" /></svg>
      <span class="tag">{peer.name}</span>
    </span>
  {/each}
</div>

<style>
  .hero {
    position: relative;
    height: 96px;
    overflow: hidden;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
  }

  .target {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 112px;
    height: 40px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1.5px var(--ui-accent);
    transform: translate(-50%, -50%);
  }

  .peer {
    position: absolute;
    top: 50%;
    display: flex;
    align-items: flex-start;
    gap: 2px;
    pointer-events: none;
  }

  .peer svg {
    width: 16px;
    height: 16px;
    fill: var(--peer);
    stroke: #fff;
    stroke-width: 1;
  }

  .tag {
    margin-top: 12px;
    padding: 2px 6px;
    border-radius: 6px;
    background: var(--peer);
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.3;
  }

  .peer.left {
    flex-direction: row-reverse;
    --peer: #ff5100;
    right: calc(50% + 28px);
    animation: drift-left 3.2s cubic-bezier(0.65, 0, 0.35, 1) infinite alternate;
  }

  .peer.right {
    --peer: var(--ui-accent);
    left: calc(50% + 24px);
    animation: drift-right 2.7s cubic-bezier(0.65, 0, 0.35, 1) infinite alternate;
  }

  .peer.left svg {
    transform: scaleX(-1);
  }

  @keyframes drift-left {
    0% { transform: translate(-30px, -30px); }
    45% { transform: translate(6px, -8px); }
    100% { transform: translate(-4px, 12px); }
  }

  @keyframes drift-right {
    0% { transform: translate(30px, 8px); }
    55% { transform: translate(-6px, -26px); }
    100% { transform: translate(34px, -10px); }
  }

  @media (prefers-reduced-motion: reduce) {
    .peer {
      animation: none;
    }
  }
</style>
