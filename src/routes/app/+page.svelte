<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import DownloadCard from '$lib/components/app/DownloadCard.svelte';
  import ConnectClaude from '$lib/components/app/ConnectClaude.svelte';
  import ProjectCard from '$lib/components/app/ProjectCard.svelte';
  import { TOUR_REPLAY_PATH } from '$lib/onboarding/tour';
  import { NEW_PROJECT_PATH } from '$lib/projects/paths';
  import { NEW_PROJECT_FLOW_PATH } from '$lib/app-routes';
  import { frameworkIconPath } from '../../../packages/desktop-ui/src/framework-logo';
  import { PIXELS, pixelSvg } from '../../../packages/home-ui/src/pixel';
  import { STACK_FRAMEWORK, STACK_ORDER } from '$lib/projects/draft';

  const LOGOS = STACK_ORDER.map((stack) => frameworkIconPath(STACK_FRAMEWORK[stack])).filter((path): path is string => Boolean(path));

  const FOLDER_PIXEL_SIZE = 6;
  const FOLDER = pixelSvg(PIXELS.folder, FOLDER_PIXEL_SIZE);

  let { data } = $props();
</script>

<svelte:head><title>Projects · Feega</title></svelte:head>

<div class="page" data-testid="projects">
  <AppHead title={$_('app.projects.title')} />

  {#if !data.projects.length}
    <div class="download" data-testid="download-first"><DownloadCard /></div>
  {/if}

  <div class="starts" class:secondary={!data.projects.length}>
    <a class="start new" href={NEW_PROJECT_FLOW_PATH} data-testid="start-new">
      <span class="logos">
        {#each LOGOS as path (path)}
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
        {/each}
      </span>
      <span class="text">
        <span class="name">{$_('app.projects.newProject')}</span>
        <span class="hint">{$_('app.projects.newProjectHint')}</span>
      </span>
    </a>
    <a class="start open" href={NEW_PROJECT_PATH} data-sveltekit-reload data-testid="start-open">
      <span class="art">{@html FOLDER}</span>
      <span class="text">
        <span class="name">{$_('app.projects.openRepo')}</span>
        <span class="hint">{$_('app.projects.openRepoHint')}</span>
      </span>
    </a>
  </div>

  {#if data.projects.length}
    <div class="grid">
      {#each data.projects as project (project.id)}
        <ProjectCard {project} />
      {/each}
    </div>
  {:else}
    <p class="empty" data-testid="projects-empty">{$_('app.projects.empty')}</p>
  {/if}

  <aside class="tour" data-testid="tour-card">
    <div class="text">
      <p class="name">{$_('app.tour.title')}</p>
      <p class="hint">{$_('app.tour.body')}</p>
    </div>
    <a class="watch" href={TOUR_REPLAY_PATH} data-sveltekit-reload>{$_('app.tour.watch')}</a>
  </aside>

  <ConnectClaude />
</div>

<style>
  .page {
    position: relative;
    isolation: isolate;
  }

  .page > :global(*:not(.glow)) {
    position: relative;
  }

  .starts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 14px;
    margin-bottom: 14px;
  }

  .download {
    margin-bottom: 14px;
  }

  @media (min-width: 720px) {
    .download {
      display: none;
    }
  }

  @media (max-width: 719.98px) {
    .secondary .start {
      min-height: 0;
      gap: 16px;
      padding: 16px 20px;
      opacity: 0.85;
    }

    .secondary .name {
      font-size: 20px;
    }
  }

  .start {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 40px;
    min-width: 0;
    min-height: 192px;
    padding: 24px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    color: #fff;
    text-decoration: none;
    transition:
      background 160ms var(--fd-ease),
      border-color 160ms var(--fd-ease),
      transform 160ms var(--fd-ease);
  }

  .start:hover {
    transform: translateY(-2px);
  }

  .start:active {
    transform: translateY(0);
  }

  .start.new {
    border-color: rgb(0 77 255 / 0.35);
    background: var(--sx-tint-blue);
  }

  .start.new:hover {
    border-color: var(--sx-blue);
    background: rgb(0 77 255 / 0.18);
  }

  .start.open {
    border-color: rgb(255 81 0 / 0.35);
    background: var(--sx-tint-accent);
  }

  .start.open:hover {
    border-color: var(--sx-accent);
    background: rgb(255 81 0 / 0.14);
  }

  .logos,
  .art {
    display: flex;
    transition: transform 260ms var(--fd-ease);
  }

  .logos {
    gap: 14px;
    color: #6f94ff;
  }

  .logos svg {
    flex: none;
    width: 28px;
    height: 28px;
  }

  .art :global(svg) {
    display: block;
  }

  .start:hover .logos,
  .start:hover .art {
    transform: translateY(-3px);
  }

  .text {
    display: block;
    min-width: 0;
  }

  .name {
    display: block;
    font-size: 26px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.05;
    text-transform: lowercase;
  }

  .hint {
    display: block;
    margin-top: 10px;
    font-size: 14px;
    color: var(--sx-ink-2);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 14px;
  }

  .empty {
    max-width: 640px;
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .tour {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin: 14px 0 32px;
    padding: 18px 20px;
    border-radius: 20px;
    background: var(--fd-card);
  }

  .tour .name {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .watch {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 0 20px;
    border-radius: 999px;
    background: var(--sx-blue);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-decoration: none;
    text-transform: lowercase;
  }

  .tour .hint {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--sx-ink-2);
  }
</style>
