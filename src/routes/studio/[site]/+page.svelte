<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import CmsSite from '@feega/cms-ui/CmsSite.svelte';
  import { Layout, type SitePort } from '@feega/cms-ui/port';
  import { apiCall } from '$lib/api/client';
  import { webPort } from '$lib/studio/web-port';

  type Site = { origin: string; slug: string };

  const UNAUTHORIZED = 401;

  let port = $state<SitePort | null>(null);
  let previewUrl = $state('');
  let webPortRef: ReturnType<typeof webPort> | null = null;
  let missing = $state(false);
  let frame = $state<HTMLIFrameElement>();

  onMount(async () => {
    const { status, body } = await apiCall<{ sites: Site[] }>('/api/v1/site-edit/sites');
    if (status === UNAUTHORIZED) {
      await goto('/login');
      return;
    }
    const site = body.sites?.find((candidate) => candidate.slug === $page.params.site);
    if (!site) {
      missing = true;
      return;
    }
    const made = webPort({
      origin: site.origin,
      call: apiCall,
      post: (message) => frame?.contentWindow?.postMessage(message, site.origin),
      listen: (handler) => {
        const hear = (event: MessageEvent) => event.source === frame?.contentWindow && event.origin === site.origin && handler(event.data);
        window.addEventListener('message', hear);

        return () => window.removeEventListener('message', hear);
      },
      show: (url) => (previewUrl = url)
    });
    webPortRef = made;
    made.openPage('/');
    port = made;
  });
</script>

<header>
  <a href="/studio" class="back">Feega Studio</a>
  <span class="site" data-testid="studio-site-name">{$page.params.site}</span>
</header>

{#if missing}
  <main><h1>Site not found</h1><p>This site is not registered for your team.</p></main>
{:else}
  <div class="body">
    <section class="panel">
      {#if port}<CmsSite {port} layout={Layout.Wide} />{:else}<p class="loading">Loading</p>{/if}
    </section>
    <section class="preview" data-testid="preview">
      {#if previewUrl}
        <iframe bind:this={frame} title="Live site" src={previewUrl} onload={() => webPortRef?.loaded()} data-testid="preview-frame"></iframe>
      {/if}
    </section>
  </div>
{/if}

<style>
  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .back {
    color: inherit;
    font-weight: 700;
    text-decoration: none;
  }

  .site {
    color: var(--ui-text-3);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(540px, 620px) minmax(0, 1fr);
    flex: 1;
    min-height: 0;
  }

  .panel {
    min-height: 0;
    border-right: 1px solid var(--ui-divider);
  }

  .preview {
    min-height: 0;
    background: color-mix(in srgb, var(--ui-text) 5%, #fff);
  }

  iframe {
    width: 100%;
    height: 100%;
    border: 0;
    background: #fff;
  }

  main {
    max-width: 560px;
    margin: 64px auto;
  }

  .loading {
    padding: 20px;
    color: var(--ui-text-3);
  }
</style>
