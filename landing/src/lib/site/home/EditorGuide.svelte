<script lang="ts">
  import { lower } from '../lower';
  import { GUIDE_COPY, GUIDE_FEATURES } from '../editor-guide';
  import { FRAGMENTS } from '../editor-guide/mock/registry';
</script>

<section class="guide site-wide" id="editor-guide" aria-labelledby="guide-title">
  <header class="band">
    <p class="eyebrow">{lower(GUIDE_COPY.eyebrow)}</p>
    <h2 id="guide-title">{lower(GUIDE_COPY.heading)}</h2>
    <p class="lead">{lower(GUIDE_COPY.lead)}</p>
  </header>

  <ul class="cards">
    {#each GUIDE_FEATURES as feature (feature.id)}
      {@const Fragment = FRAGMENTS[feature.id]}
      <li class="card" data-feature={feature.id}>
        <h3>{lower(feature.title)}</h3>
        <figure class="visual">
          <div class="box" aria-hidden="true" data-mock-for={feature.id}><Fragment /></div>
          <figcaption class="sr">{feature.alt}</figcaption>
        </figure>
        <p class="text">{lower(feature.text)}</p>
        {#if feature.docs}
          <a class="docs" data-docs-link href={feature.docs}>{lower('How scope and Detach work')}</a>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  .guide {
    padding: var(--site-section) var(--site-gutter);
    box-sizing: border-box;
    color: var(--site-ink);
  }

  p,
  h2,
  h3 {
    margin: 0;
  }

  .band {
    width: 100vw;
    margin: 0 calc(50% - 50vw) 32px;
    padding: 200px var(--site-gutter) 72px;
    box-sizing: border-box;
    text-align: center;
    background:
      linear-gradient(180deg, rgb(0 0 0 / 0.1) 0%, rgb(0 0 0 / 0.45) 45%, var(--site-bg) 100%),
      url('/img/pixel-band.png') center top / cover no-repeat;
    image-rendering: pixelated;
  }

  .band .lead {
    max-width: 560px;
    margin-inline: auto;
  }

  .eyebrow {
    color: #ff8a3d;
  }

  h2 {
    margin-top: 16px;
    font-size: 34px;
    line-height: 36px;
    letter-spacing: -0.04em;
    font-weight: 400;
  }

  .lead {
    margin-top: 16px;
    opacity: 0.85;
  }

  .cards {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: 1fr;
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 24px;
    box-sizing: border-box;
    border: 1px solid var(--site-line);
    border-radius: 16px;
    background: #0b0b0b;
  }

  h3 {
    overflow: hidden;
    font-size: 18px;
    line-height: 22px;
    letter-spacing: -0.03em;
    font-weight: 400;
    text-align: center;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .visual {
    margin: 20px 0;
  }

  .box {
    display: grid;
    place-items: center;
    height: 220px;
    border-radius: 12px;
    background: radial-gradient(circle at 50% 45%, #1c1c1c 0%, #0d0d0d 70%);
    overflow: hidden;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    white-space: nowrap;
    clip-path: inset(50%);
  }

  .text {
    text-align: center;
    opacity: 0.7;
  }

  .docs {
    text-align: center;
    color: inherit;
    opacity: 0.7;
    text-decoration: underline;
  }

  @media (min-width: 700px) {
    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 810px) {
    .guide {
      padding-inline: 0;
    }

    .band {
      padding: 280px 24px 96px;
      margin-bottom: 56px;
    }

    h2 {
      font-size: 40px;
      line-height: 42px;
    }
  }

  @media (min-width: 1100px) {
    .cards {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
