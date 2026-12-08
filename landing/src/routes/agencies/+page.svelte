<script lang="ts">
  import { AGENCIES_COMPARE, AGENCIES_CTA, AGENCIES_FAQ, AGENCIES_HERO, AGENCIES_META, AGENCIES_PRICING, AGENCIES_PROBLEM, AGENCIES_ROLES, AGENCIES_STEPS } from '$lib/site/agencies';
  import { HEADLESS_PATH } from '$lib/site/headless';
  import { APP_URL, DOWNLOAD_PATH } from '$lib/site/links';
  import { faqJsonLd } from '$lib/site/structured-data';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import CommandField from '$lib/site/CommandField.svelte';
  import PricingFaq from '$lib/site/pricing/PricingFaq.svelte';
  import StudioDemo from '$lib/site/agencies/StudioDemo.svelte';

  const STUDIO_URL = `${APP_URL}/app/studios`;
</script>

<svelte:head>
  <title>{AGENCIES_META.title}</title>
  <meta name="description" content={AGENCIES_META.description} />
  <meta property="og:title" content={AGENCIES_META.title} />
  <meta property="og:description" content={AGENCIES_META.description} />
  <meta name="twitter:title" content={AGENCIES_META.title} />
  <meta name="twitter:description" content={AGENCIES_META.description} />
  {@html faqJsonLd(AGENCIES_FAQ)}
</svelte:head>

<div class="raised">
  <main class="page site-wide">
    <section class="hero">
      <p class="eyebrow">for agencies</p>
      <h1>{AGENCIES_HERO.heading}</h1>
      <p class="lead">{AGENCIES_HERO.lead}</p>
      <div class="actions">
        <a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'agencies_hero' })}>download the editor</a>
        <a class="ghost" href={STUDIO_URL} {...eventAttrs('sign_in_click', { place: 'agencies_hero' })}>open studio</a>
      </div>
      <StudioDemo />
    </section>

    <section class="block">
      <h2>{AGENCIES_PROBLEM.heading}</h2>
      <div class="prose">
        {#each AGENCIES_PROBLEM.lines as line (line)}<p>{line}</p>{/each}
      </div>
    </section>

    <section class="block">
      <h2>how it works</h2>
      <ol class="steps">
        {#each AGENCIES_STEPS as step, i (step.title)}
          <li>
            <span class="num">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        {/each}
      </ol>
    </section>

    <section class="block">
      <h2>{AGENCIES_COMPARE.heading}</h2>
      <p class="sub">{AGENCIES_COMPARE.lead}</p>
      <div class="table" role="table" aria-label="Feega compared with a CMS">
        <div class="row head" role="row">
          <span role="columnheader"></span>
          <span role="columnheader">a cms</span>
          <span role="columnheader" class="us">Feega</span>
        </div>
        {#each AGENCIES_COMPARE.rows as row (row.label)}
          <div class="row" role="row">
            <span role="rowheader" class="label">{row.label}</span>
            <span role="cell">{row.cms}</span>
            <span role="cell" class="us">{row.feega}</span>
          </div>
        {/each}
      </div>
    </section>

    <section class="block">
      <h2>{AGENCIES_ROLES.heading}</h2>
      <p class="sub">{AGENCIES_ROLES.lead}</p>
      <ul class="roles">
        {#each AGENCIES_ROLES.roles as role (role.name)}
          <li><strong>{role.name}</strong><span>{role.note}</span></li>
        {/each}
      </ul>
      <ul class="notes">
        {#each AGENCIES_ROLES.notes as note (note)}<li>{note}</li>{/each}
      </ul>
    </section>

    <section class="pricing">
      <p>{AGENCIES_PRICING}</p>
      <a href="/pricing">see pricing →</a>
    </section>

    <p class="more">Building storefronts? <a href={HEADLESS_PATH}>Feega for headless commerce →</a></p>

    <PricingFaq items={AGENCIES_FAQ} heading="questions agencies ask" />

    <section class="cta">
      <h2>{AGENCIES_CTA.heading}</h2>
      <p class="sub">{AGENCIES_CTA.lead}</p>
      <div class="actions">
        <a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'agencies_cta' })}>download the editor</a>
      </div>
      <div class="command"><CommandField command={AGENCIES_CTA.command} /></div>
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
    max-width: 14ch;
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

  .roles {
    display: grid;
    gap: 8px;
    margin: 0 0 24px;
    padding: 0;
    list-style: none;
  }

  .roles li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 16px;
    padding: 14px 18px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .roles span {
    opacity: 0.65;
  }

  .notes {
    display: grid;
    gap: 8px;
    max-width: 640px;
    margin: 0;
    padding: 0 0 0 20px;
    opacity: 0.8;
  }

  .pricing {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px 24px;
    margin-top: 112px;
    padding: 28px 24px;
    border-radius: var(--ui-radius-md, 6px);
    background: #2f6bff;
    color: #fff;
  }

  .pricing p {
    margin: 0;
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.04em;
  }

  .more {
    margin: 40px 0 0;
    opacity: 0.75;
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

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
      font-size: 18px;
    }

    h1 {
      max-width: 12ch;
      font-size: 110px;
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

    .roles {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
