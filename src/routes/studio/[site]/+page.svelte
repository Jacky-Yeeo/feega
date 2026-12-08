<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import Studio from '@feega/cms-ui/Studio.svelte';
  import type { SitePort } from '@feega/cms-ui/port';
  import { apiCall, viewerSession } from '$lib/api/client';
  import { alternatesOf, sameSite } from '@feega/site-text/address';
  import { loginPathFor } from '$lib/return-path';
  import { webPort } from '$lib/studio/web-port';

  type Site = { origin: string; slug: string };

  const UNAUTHORIZED = 401;
  const NOT_REGISTERED = 'This site is not registered for your team.';
  const STUDIO_HOME = '/studio';

  let port = $state<SitePort | null>(null);
  let previewUrl = $state('');
  let webPortRef: ReturnType<typeof webPort> | null = null;
  let missing = $state(false);
  let frame = $state<HTMLIFrameElement>();
  let email = $state<string>();

  onMount(async () => {
    void viewerSession().then((session) => (email = session?.user.email));
    const { status, body } = await apiCall<{ sites: Site[] }>('/api/v1/site-edit/sites');
    if (status === UNAUTHORIZED) {
      await goto(loginPathFor(new URL(location.href)));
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
      post: (message) => alternatesOf(site.origin).forEach((target) => frame?.contentWindow?.postMessage(message, target)),
      listen: (handler) => {
        const hear = (event: MessageEvent) => event.source === frame?.contentWindow && sameSite(event.origin, site.origin) && handler(event.data);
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

<Studio {port} site={$page.params.site} home={STUDIO_HOME} {email} {preview} notice={missing ? NOT_REGISTERED : ''} />

{#snippet preview()}
  <div class="page">
    {#if previewUrl}
      <iframe bind:this={frame} title="Live site" src={previewUrl} onload={() => webPortRef?.loaded()} data-testid="preview-frame"></iframe>
    {/if}
  </div>
{/snippet}

<style>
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
</style>
