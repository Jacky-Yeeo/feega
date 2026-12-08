<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { apiCall } from '$lib/api/client';

  type Site = { origin: string; slug: string };

  const UNAUTHORIZED = 401;

  let sites = $state<Site[] | null>(null);

  onMount(async () => {
    const { status, body } = await apiCall<{ sites: Site[] }>('/api/v1/site-edit/sites');
    if (status === UNAUTHORIZED) {
      await goto('/login');
      return;
    }
    sites = body.sites ?? [];
    if (sites.length === 1) {
      await goto(`/studio/${sites[0].slug}`, { replaceState: true });
    }
  });
</script>

<header><strong>Feega Studio</strong></header>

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
  header {
    padding: 14px 20px;
    border-bottom: 1px solid var(--ui-divider);
  }

  main {
    max-width: 560px;
    margin: 64px auto;
    padding: 0 20px;
  }

  h1 {
    margin: 0 0 12px;
    font-size: 22px;
    letter-spacing: -0.02em;
  }

  ul {
    padding: 0;
    list-style: none;
  }

  a {
    display: block;
    margin-bottom: 8px;
    padding: 12px 14px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md);
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    border-color: var(--ui-accent);
  }
</style>
