<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import StudioBar from '@feega/cms-ui/StudioBar.svelte';
  import { apiCall, viewerSession } from '$lib/api/client';
  import { loginPathFor } from '$lib/return-path';

  type Site = { origin: string; slug: string };

  const UNAUTHORIZED = 401;

  let sites = $state<Site[] | null>(null);
  let email = $state<string>();

  onMount(async () => {
    void viewerSession().then((session) => (email = session?.user.email));
    const { status, body } = await apiCall<{ sites: Site[] }>('/api/v1/site-edit/sites');
    if (status === UNAUTHORIZED) {
      await goto(loginPathFor(new URL(location.href)));
      return;
    }
    sites = body.sites ?? [];
    if (sites.length === 1) {
      await goto(`/studio/${sites[0].slug}`, { replaceState: true });
    }
  });
</script>

<StudioBar {email} />

<main>
  {#if sites === null}
    <p>Loading</p>
  {:else if sites.length === 0}
    <h1>No sites yet</h1>
    <p data-testid="studio-empty">Your agency has not added a site for you. Ask them to add one in Feega.</p>
  {:else}
    <h1>Your sites</h1>
    <ul>
      {#each sites as site (site.slug)}
        <li><a href={`/studio/${site.slug}`} data-testid="studio-site">{site.slug}</a></li>
      {/each}
    </ul>
  {/if}
</main>

<style>
  main {
    flex: 1;
    width: 100%;
    max-width: 560px;
    margin: 0 auto;
    padding: 64px 20px;
    box-sizing: border-box;
    overflow: auto;
  }

  h1 {
    margin: 0 0 12px;
    font-size: 18px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  p {
    color: var(--ui-text-2);
  }

  ul {
    padding: 0;
    list-style: none;
  }

  a {
    display: block;
    margin-bottom: 8px;
    padding: 10px 14px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    text-decoration: none;
  }

  a:hover {
    background: var(--ui-input-hover);
  }
</style>
