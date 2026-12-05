<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import ProjectCard from '$lib/components/app/ProjectCard.svelte';
  import { NEW_PROJECT_PATH } from '$lib/projects/paths';
  import { NEW_PROJECT_FLOW_PATH } from '$lib/app-routes';
  import { frameworkIconPath } from '../../../packages/desktop-ui/src/framework-logo';
  import GitBranchIcon from '@lucide/svelte/icons/git-branch';
  import { STACK_FRAMEWORK, STACK_ORDER } from '$lib/projects/draft';

  const LOGOS = STACK_ORDER.map((stack) => frameworkIconPath(STACK_FRAMEWORK[stack])).filter((path): path is string => Boolean(path));

  let { data } = $props();
</script>

<svelte:head><title>Projects · Feega</title></svelte:head>

<div class="page" data-testid="projects">
  <AppHead title={$_('app.projects.title')} />

  <div class="starts">
    <a class="start" href={NEW_PROJECT_FLOW_PATH} data-testid="start-new">
      <span class="logos">
        {#each LOGOS as path (path)}
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
        {/each}
      </span>
      <span class="name">{$_('app.projects.newProject')}</span>
      <span class="hint">{$_('app.projects.newProjectHint')}</span>
    </a>
    <a class="start" href={NEW_PROJECT_PATH} data-sveltekit-reload data-testid="start-open">
      <span class="logos"><GitBranchIcon size={22} aria-hidden="true" /></span>
      <span class="name">{$_('app.projects.openRepo')}</span>
      <span class="hint">{$_('app.projects.openRepoHint')}</span>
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
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 14px;
    margin-bottom: 28px;
  }

  .start {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 190px;
    padding: 24px;
    border: 1px solid rgb(255 81 0 / 0.35);
    border-radius: var(--sx-radius-xl);
    background: var(--sx-tint-accent);
    color: var(--sx-ink);
    text-decoration: none;
  }

  .start:hover {
    background: rgb(255 81 0 / 0.14);
    border-color: var(--sx-accent);
  }

  .start:first-child {
    background: var(--sx-tint-blue);
    border-color: rgb(0 77 255 / 0.35);
  }

  .start:first-child:hover {
    background: rgb(0 77 255 / 0.18);
    border-color: var(--sx-blue);
  }

  .logos {
    display: flex;
    gap: 10px;
    color: #6f94ff;
    margin-bottom: auto;
  }

  .start:last-child .logos {
    color: var(--sx-accent);
  }

  .logos svg {
    width: 22px;
    height: 22px;
  }

  .name {
    font-size: 20px;
    font-weight: 600;
  }

  .hint {
    font-size: 14px;
    line-height: 1.5;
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
</style>
