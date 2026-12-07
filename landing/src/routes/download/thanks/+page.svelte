<script lang="ts">
  import { onMount } from 'svelte';
  import Mark from '$lib/site/Mark.svelte';
  import ThanksPicker from '$lib/site/download/ThanksPicker.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import { MIRROR_URL, Mode, thanksFor, type Thanks } from '$lib/site/download/thanks';
  import { CardKind, THANKS_CARDS, THANKS_PAGE } from '$lib/site/download/thanks-copy';
  import { THANKS_META } from '$lib/site/seo';

  let thanks = $state<Thanks | null>(null);
  let frame = $state('');

  onMount(() => {
    thanks = thanksFor(location.search, navigator.userAgent);
    frame = thanks.mode === Mode.Auto && thanks.file ? thanks.file.href : '';
  });

  const cardEvents = (kind: CardKind) => {
    if (kind === CardKind.Github) {
      return eventAttrs('github_click', { place: 'thanks' });
    }

    if (kind === CardKind.Docs) {
      return eventAttrs('docs_click', { place: 'thanks' });
    }

    return {};
  };
</script>

<svelte:head>
  <title>{THANKS_META.title}</title>
  <meta name="description" content={THANKS_META.description} />
</svelte:head>

<main class="page">
  <Mark size={44} />
  <h1>{THANKS_PAGE.title}</h1>

  {#if thanks?.file && thanks.mode !== Mode.Phone}
    <p class="lead">{THANKS_PAGE.before} <a href={thanks.file.href}>{THANKS_PAGE.retry}</a> {THANKS_PAGE.after}</p>
    <p class="note">{THANKS_PAGE.mirrorBefore} <a href={MIRROR_URL}>{THANKS_PAGE.mirror}</a></p>
  {/if}

  {#if thanks?.mode === Mode.Phone}
    <p class="lead">{THANKS_PAGE.phone} <a href="/download">{THANKS_PAGE.phoneLink}</a></p>
  {/if}

  {#if thanks?.mode === Mode.Pick}
    <ThanksPicker />
  {/if}

  {#if frame}
    <iframe class="hidden" title="download" src={frame} width="0" height="0" tabindex="-1" aria-hidden="true"></iframe>
  {/if}

  <ul class="cards">
    {#each THANKS_CARDS as card (card.kind)}
      <li class="card">
        <span class="logo">{#if card.icon}{@html card.icon}{:else}<Mark size={24} />{/if}</span>
        <h2>{card.title}</h2>
        <p>{card.text}</p>
        <a class="action" href={card.href} {...cardEvents(card.kind)}>{card.action} →</a>
      </li>
    {/each}
  </ul>
</main>

<style>
  .page {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 120px var(--site-gutter) var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
    text-align: center;
  }

  h1 {
    margin: 24px 0 0;
    font-size: 38px;
    line-height: 1;
    letter-spacing: -0.05em;
    font-variation-settings: 'wght' 600;
  }

  .lead {
    margin: 20px 0 0;
    font-size: 18px;
    opacity: 0.75;
  }

  .note {
    margin: 8px 0 0;
    font-size: 15px;
    opacity: 0.6;
  }

  a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .hidden {
    position: absolute;
    width: 0;
    height: 0;
    border: 0;
    visibility: hidden;
  }

  .cards {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: 1fr;
    gap: 16px;
    width: 100%;
    max-width: 820px;
    margin: 56px 0 0;
    padding: 0;
    list-style: none;
    text-align: left;
  }

  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 24px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-lg);
    background: #0b0b0b;
  }

  .logo :global(svg) {
    display: block;
    width: 24px;
    height: 24px;
  }

  h2 {
    margin: 28px 0 0;
    font-size: 20px;
    letter-spacing: -0.02em;
    font-variation-settings: 'wght' 600;
  }

  .card p {
    margin: 8px 0 20px;
    font-size: 15px;
    opacity: 0.7;
  }

  .action {
    margin-top: auto;
    padding: 7px 14px;
    border: 1px solid var(--sx-line-strong);
    border-radius: var(--sx-radius-sm);
    font-size: 14px;
    font-weight: 500;
    text-decoration: none;
  }

  .action:hover {
    border-color: #ff5100;
    color: #ff5100;
  }

  @media (min-width: 810px) {
    .page {
      padding-top: 150px;
    }

    h1 {
      font-size: 60px;
    }

    .lead {
      font-size: 20px;
    }

    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
