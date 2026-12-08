<script lang="ts">
  import { HEADLESS_COMPARE, HEADLESS_CTA, HEADLESS_EDITS, HEADLESS_FAQ, HEADLESS_HERO, HEADLESS_META, HEADLESS_PROBLEM, HEADLESS_ROLES, HEADLESS_STACKS, HEADLESS_STEPS } from '$lib/site/headless';
  import { AGENCIES_PATH } from '$lib/site/agencies';
  import { APP_URL, DOCS_URL, DOWNLOAD_PATH } from '$lib/site/links';
  import { faqJsonLd } from '$lib/site/structured-data';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import CommandField from '$lib/site/CommandField.svelte';
  import PricingFaq from '$lib/site/pricing/PricingFaq.svelte';
  import StudioDemo from '$lib/site/agencies/StudioDemo.svelte';

  const STUDIO_URL = `${APP_URL}/app/studios`;
  const FRAMEWORKS_URL = `${DOCS_URL}/frameworks/supported-frameworks/`;
</script>

<svelte:head>
  <title>{HEADLESS_META.title}</title>
  <meta name="description" content={HEADLESS_META.description} />
  <meta property="og:title" content={HEADLESS_META.title} />
  <meta property="og:description" content={HEADLESS_META.description} />
  <meta name="twitter:title" content={HEADLESS_META.title} />
  <meta name="twitter:description" content={HEADLESS_META.description} />
  {@html faqJsonLd(HEADLESS_FAQ)}
</svelte:head>

<div class="raised">
  <main class="page site-wide">
    <section class="hero">
      <p class="eyebrow">headless commerce</p>
      <h1>{HEADLESS_HERO.heading}</h1>
      <p class="lead">{HEADLESS_HERO.lead}</p>
      <div class="actions">
        <a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'headless_hero' })}>download the editor</a>
        <a class="ghost" href={STUDIO_URL} {...eventAttrs('sign_in_click', { place: 'headless_hero' })}>open studio</a>
      </div>
      <StudioDemo />
    </section>

    <section class="block">
      <h2>{HEADLESS_PROBLEM.heading}</h2>
      <div class="prose">
        {#each HEADLESS_PROBLEM.lines as line (line)}<p>{line}</p>{/each}
      </div>
    </section>

    <section class="block">
      <h2>how it works</h2>
      <ol class="steps">
        {#each HEADLESS_STEPS as step, i (step.title)}
          <li>
            <span class="num">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        {/each}
      </ol>
    </section>

    <section class="block">
      <h2>{HEADLESS_EDITS.heading}</h2>
      <p class="sub">{HEADLESS_EDITS.lead}</p>
      <div class="split">
        {#each [HEADLESS_EDITS.inFeega, HEADLESS_EDITS.inCommerceAdmin] as column (column.title)}
          <div class="card">
            <h3>{column.title}</h3>
            <ul>
              {#each column.items as item (item)}<li>{item}</li>{/each}
            </ul>
          </div>
        {/each}
      </div>
      <p class="note">{HEADLESS_EDITS.note}</p>
    </section>

    <section class="block">
      <h2>{HEADLESS_STACKS.heading}</h2>
      <p class="sub">{HEADLESS_STACKS.lead}</p>
      <ul class="notes">
        {#each HEADLESS_STACKS.notes as note (note)}<li>{note}</li>{/each}
      </ul>
      <p class="note"><a href={FRAMEWORKS_URL}>see supported frameworks →</a></p>
    </section>

    <section class="block">
      <h2>{HEADLESS_COMPARE.heading}</h2>
      <p class="sub">{HEADLESS_COMPARE.lead}</p>
      <div class="table" role="table" aria-label="Feega compared with visual builders">
        <div class="row head" role="row">
          <span role="columnheader"></span>
          <span role="columnheader">Builder.io, Storyblok, Makeswift, Plasmic</span>
          <span role="columnheader" class="us">Feega</span>
        </div>
        {#each HEADLESS_COMPARE.rows as row (row.label)}
          <div class="row" role="row">
            <span role="rowheader" class="label">{row.label}</span>
            <span role="cell">{row.builders}</span>
            <span role="cell" class="us">{row.feega}</span>
          </div>
        {/each}
      </div>
      <p class="note">{HEADLESS_COMPARE.note}</p>
    </section>

    <section class="block">
      <h2>{HEADLESS_ROLES.heading}</h2>
      <p class="sub">{HEADLESS_ROLES.lead}</p>
      <ul class="notes">
        {#each HEADLESS_ROLES.notes as note (note)}<li>{note}</li>{/each}
      </ul>
      <p class="note">Working for clients? <a href={AGENCIES_PATH}>Feega for agencies →</a></p>
    </section>

    <PricingFaq items={HEADLESS_FAQ} heading="questions storefront teams ask" />

    <section class="cta">
      <h2>{HEADLESS_CTA.heading}</h2>
      <p class="sub">{HEADLESS_CTA.lead}</p>
      <div class="actions">
        <a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'headless_cta' })}>download the editor</a>
      </div>
      <div class="command"><CommandField command={HEADLESS_CTA.command} /></div>
    </section>
  </main>
</div>

<style>
  .raised {
    background: var(--site-raised);
  }

  .page {
    padding: 140px 12px var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
  }

  a {
    color: inherit;
  }

  .eyebrow {
    margin: 0 0 16px;
    font-family: 'DM Mono', monospace;
    font-size: 13px;
    color: #ff5100;
  }

  h1 {
    margin: 0;
    max-width: 16ch;
    font-size: 56px;
    font-weight: 600;
    line-height: 0.98;
    letter-spacing: -0.05em;
  }

  h2 {
    margin: 0 0 20px;
    font-size: 36px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.045em;
  }

  h3 {
    margin: 0 0 8px;
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .lead {
    max-width: 640px;
    margin: 24px 0 28px;
    font-size: 20px;
    line-height: 1.35;
    opacity: 0.75;
  }

  .sub {
    max-width: 640px;
    margin: 0 0 28px;
    font-size: 18px;
    opacity: 0.7;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 48px;
  }

  .primary,
  .ghost {
    display: inline-flex;
    align-items: center;
    height: 44px;
    padding: 0 20px;
    border-radius: 999px;
    text-decoration: none;
    letter-spacing: -0.02em;
  }

  .primary {
    background: #ff5100;
    color: #fff;
  }

  .ghost {
    border: 1px solid #2f6bff;
    color: #8fb0ff;
  }

  .block {
    margin-top: 112px;
  }

  .prose {
    display: grid;
    gap: 14px;
    max-width: 640px;
    font-size: 20px;
    line-height: 1.35;
  }

  .prose p {
    margin: 0;
    opacity: 0.8;
  }

  .steps {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .steps li {
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .steps p {
    margin: 0;
    opacity: 0.75;
  }

  .num {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin-bottom: 14px;
    border-radius: 999px;
    background: #2f6bff;
    color: #fff;
    font-size: 14px;
  }

  .table {
    display: grid;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
    overflow: hidden;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr;
    gap: 6px;
    padding: 16px 18px;
    border-top: 1px solid var(--site-line);
  }

  .row:first-child {
    border-top: 0;
  }

  .row.head {
    display: none;
    font-family: 'DM Mono', monospace;
    font-size: 13px;
    opacity: 0.7;
  }

  .label {
    font-family: 'DM Mono', monospace;
    font-size: 13px;
    color: rgb(240 238 233 / 0.55);
  }

  .us {
    color: #ff7a33;
  }

  .notes {
    display: grid;
    gap: 8px;
    max-width: 640px;
    margin: 0;
    padding: 0 0 0 20px;
    opacity: 0.8;
  }

  .cta {
    margin-top: 112px;
    text-align: center;
  }

  .cta .sub {
    margin-inline: auto;
  }

  .cta .actions {
    justify-content: center;
    margin-bottom: 20px;
  }

  .command {
    max-width: 320px;
    margin: 0 auto;
  }

  .split {
    display: grid;
    gap: 12px;
  }

  .card {
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .card ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0 0 0 20px;
    opacity: 0.8;
  }

  .note {
    max-width: 640px;
    margin: 20px 0 0;
    opacity: 0.7;
  }

  .note a {
    color: #8fb0ff;
  }

  .notes + .note {
    margin-top: 24px;
  }

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
      font-size: 18px;
    }

    h1 {
      max-width: 14ch;
      font-size: 96px;
    }

    h2 {
      font-size: 56px;
    }

    .lead {
      font-size: 26px;
    }

    .steps {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .row {
      grid-template-columns: 160px 1fr 1fr;
      gap: 24px;
    }

    .row.head {
      display: grid;
    }

    .split {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
