<script lang="ts">
  import { qrOf } from './share-qr';

  let { url }: { url: string } = $props();

  const qr = $derived(qrOf(url));
</script>

<figure class="qr" data-testid="share-qr">
  <svg viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code of the live link"><path d={qr.path} /></svg>
  <figcaption>Scan to open on your phone</figcaption>
</figure>

<style>
  .qr {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 88px;
    margin: 0;
  }

  svg {
    display: block;
    width: 72px;
    height: 72px;
    padding: 5px;
    border-radius: var(--ui-radius-sm);
    background: #fff;
    fill: #0a0a0a;
  }

  figcaption {
    color: var(--ui-text-3);
    font-size: 10px;
    line-height: 1.25;
    text-align: center;
  }
</style>
