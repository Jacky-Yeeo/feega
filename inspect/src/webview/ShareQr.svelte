<script lang="ts">
  import { qrOf } from './share-qr';

  let { url }: { url: string } = $props();

  const qr = $derived(qrOf(url));
</script>

<div class="qr" data-testid="share-qr" title="Scan to open on a phone">
  <svg viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code of the live link"><path d={qr.path} /></svg>
</div>

<style>
  .qr {
    display: grid;
    place-items: center;
    align-self: center;
    padding: 10px;
    border-radius: var(--ui-radius-md, 8px);
    background: #fff;
  }

  svg {
    display: block;
    width: 132px;
    height: 132px;
    fill: #0a0a0a;
  }
</style>
