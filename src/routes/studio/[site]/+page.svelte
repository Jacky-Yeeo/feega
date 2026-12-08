<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import StudioBar from '@feega/cms-ui/StudioBar.svelte';
  import CmsSite from '@feega/cms-ui/CmsSite.svelte';
  import { Layout, type SitePort } from '@feega/cms-ui/port';
  import { apiCall, viewerSession } from '$lib/api/client';
  import { webPort } from '$lib/studio/web-port';

  type Site = { origin: string; slug: string };

  const UNAUTHORIZED = 401;

  let port = $state<SitePort | null>(null);
  let previewUrl = $state('');
  let webPortRef: ReturnType<typeof webPort> | null = null;
  let missing = $state(false);
  let frame = $state<HTMLIFrameElement>();
  let email = $state<string>();
  let pagesOpen = $state(true);
  let previewOpen = $state(true);

  onMount(async () => {
    void viewerSession().then((session) => (email = session?.user.email));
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

<StudioBar site={$page.params.site} {email} {pagesOpen} {previewOpen} ontogglepages={() => (pagesOpen = !pagesOpen)} ontogglepreview={() => (previewOpen = !previewOpen)} />

{#if missing}
  <main><h1>Site not found</h1><p>This site is not registered for your team.</p></main>
{:else}
  <div class="body" class:preview={previewOpen}>
    <section class="panel">
      {#if port}<CmsSite {port} layout={Layout.Wide} {pagesOpen} />{:else}<p class="loading">Loading</p>{/if}
    </section>
    {#if previewOpen}
      <section class="preview" data-testid="preview">
        <div class="page">
          {#if previewUrl}
            <iframe bind:this={frame} title="Live site" src={previewUrl} onload={() => webPortRef?.loaded()} data-testid="preview-frame"></iframe>
          {/if}
        </div>
      </section>
    {/if}
  </div>
{/if}

<style>
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: 1;
    min-height: 0;
  }

  .body.preview {
    grid-template-columns: minmax(0, 1fr) minmax(0, 46%);
  }

  .panel {
    min-height: 0;
    min-width: 0;
  }

  .preview {
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
    background: #fff;
  }

  .page {
    height: 100%;
  }

  iframe {
    display: block;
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
