<script lang="ts">
  import { AGENCIES_VIDEO } from './index';
</script>

<figure class="demo" data-hides-ask-ai>
  {#if AGENCIES_VIDEO}
    <video src={AGENCIES_VIDEO.src} poster={AGENCIES_VIDEO.poster} autoplay muted loop playsinline aria-label="A client edits a headline in Feega Studio and publishes it"></video>
  {:else}
    <div class="frame" aria-hidden="true">
      <div class="bar"><i></i><i></i><i></i><span>studio.client-site.com</span></div>
      <div class="page">
        <p class="kicker">Maple &amp; Co. bakery</p>
        <p class="title">Fresh bread, every morning<span class="caret"></span></p>
        <p class="body">Baked at six, gone by noon.</p>
        <span class="chip">draft saved</span>
      </div>
      <div class="publish">publish</div>
    </div>
  {/if}
</figure>

<style>
  .demo {
    margin: 0;
  }

  video,
  .frame {
    display: block;
    width: 100%;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .frame {
    position: relative;
    overflow: hidden;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--site-line);
    font-family: 'DM Mono', monospace;
    font-size: 12px;
    color: rgb(240 238 233 / 0.55);
  }

  .bar i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--site-line);
  }

  .bar span {
    margin-left: 10px;
  }

  .page {
    display: grid;
    gap: 10px;
    padding: 40px 24px 72px;
  }

  .page p {
    margin: 0;
  }

  .kicker {
    font-family: 'DM Mono', monospace;
    font-size: 12px;
    opacity: 0.55;
  }

  .title {
    display: inline-block;
    width: fit-content;
    max-width: 100%;
    padding: 2px 6px;
    margin-left: -6px;
    outline: 2px solid #2f6bff;
    border-radius: 4px;
    font-size: clamp(28px, 6vw, 56px);
    font-weight: 600;
    line-height: 1.05;
    letter-spacing: -0.04em;
  }

  .caret {
    display: inline-block;
    width: 3px;
    height: 0.9em;
    margin-left: 4px;
    vertical-align: -0.1em;
    background: #ff5100;
  }

  .body {
    opacity: 0.7;
  }

  .chip {
    width: fit-content;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgb(47 107 255 / 0.18);
    color: #8fb0ff;
    font-size: 13px;
  }

  .publish {
    position: absolute;
    right: 16px;
    bottom: 16px;
    padding: 9px 18px;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
    font-size: 14px;
  }
</style>
