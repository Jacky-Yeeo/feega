<script lang="ts">
  import { FRAME_ANCESTORS_HEADER, snippetOf } from '$lib/studio/snippet';
  import { invalidateAll } from '$app/navigation';
  import { onMount } from 'svelte';
  import { apiCall } from '$lib/api/client';
  import { TEAM_PATH } from '$lib/settings/paths';
  import { dotenvOf, varsFor } from '$lib/studio/dotenv';

  type Site = { origin: string; slug: string; orgId: string; repo?: string; branch?: string };
  type Team = { orgId: string; canManage: boolean; github: { login: string } | null };

  const DEFAULT_BRANCH = 'main';
  const OK = 200;

  let sites = $state<Site[]>([]);
  let teams = $state<Team[]>([]);
  let loaded = $state(false);
  const feegaOrigin = $derived(typeof location === 'undefined' ? 'https://oh.feega.app' : location.origin);
  const snippet = $derived(snippetOf(feegaOrigin));
  let origin = $state('');
  let repo = $state('');
  let branch = $state(DEFAULT_BRANCH);
  let error = $state('');

  type KeyState = { name: string; published: boolean };

  const KEYS_PATH = '/api/v1/site-edit/keys';

  let keysOf = $state<string | null>(null);
  let keys = $state<KeyState[]>([]);
  let pasted = $state('');
  let keyMessage = $state('');

  async function openKeys(site: Site) {
    keysOf = keysOf === site.origin ? null : site.origin;
    keyMessage = '';
    pasted = '';
    if (keysOf) {
      const { body } = await apiCall<{ keys?: KeyState[]; error?: string }>(`${KEYS_PATH}?origin=${encodeURIComponent(site.origin)}`);
      keys = body.keys ?? [];
      keyMessage = body.error ?? '';
    }
  }

  async function uploadKeys(site: Site) {
    const vars = varsFor(keys.map((one) => one.name), dotenvOf(pasted));
    if (vars.length === 0) {
      keyMessage = 'None of the keys the views need were found in what you pasted';
      return;
    }
    const { status, body } = await apiCall<{ keys?: KeyState[]; error?: string }>(KEYS_PATH, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: site.origin, vars }) });
    keys = body.keys ?? keys;
    pasted = '';
    keyMessage = status === OK ? `${vars.length} published to Feega, encrypted` : (body.error ?? 'Could not publish the keys');
  }

  const github = $derived(teams[0]?.github ?? null);
  const managed = $derived(sites);
  const admin = $derived(teams.some((team) => team.canManage));
  const seesTeam = $derived(teams.length > 0);

  async function load() {
    const { body } = await apiCall<{ sites: Site[]; teams: Team[] }>('/api/v1/site-edit/sites');
    sites = body.sites ?? [];
    teams = body.teams ?? [];
    loaded = true;
  }

  async function register(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    const { status, body } = await apiCall<{ error?: string }>('/api/v1/site-edit/sites', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: origin.trim().replace(/\/$/, ''), repo: repo.trim(), branch: branch.trim() }) });
    if (status !== OK) {
      error = body.error ?? 'Could not register the site';
      return;
    }
    origin = '';
    repo = '';
    await load();
  }

  async function disconnect() {
    await fetch('/api/cloud/github/logout', { method: 'POST' });
    await load();
    await invalidateAll();
  }

  onMount(load);
</script>

<svelte:head><title>Sites · Feega</title></svelte:head>

<div class="page">
  <h1>Sites</h1>
  <p class="lead">Register the sites you manage for your clients. Content editors sign in to Feega Studio and edit the content. Changes land in your GitHub repository.</p>

  {#if seesTeam}
  <section data-testid="team-github">
    <h2>GitHub</h2>
    {#if !loaded}
      <p>Loading</p>
    {:else if github}
      <p data-testid="github-connected">Connected as <strong>{github.login}</strong>. Every change is committed with this connection. Content editors never connect GitHub.</p>
      {#if admin}<button type="button" onclick={disconnect}>Disconnect</button>{/if}
    {:else if !admin}
      <p data-testid="github-missing">Your team has not connected GitHub yet. Ask an owner or admin to connect it.</p>
    {:else}
      <p>Connect GitHub once for your whole team. Content editors never connect their own.</p>
      <a class="primary" href="/api/cloud/github?next=%2Fapp%2Fsites" data-testid="connect-github">Connect GitHub</a>
    {/if}
  </section>
  {/if}

  <section data-testid="team-sites">
    <h2>Registered sites</h2>
    {#if managed.length === 0}
      <p>No sites yet.</p>
    {:else}
      <ul>
        {#each managed as site (site.origin)}
          <li data-testid="site-row">
            <span class="origin">{site.origin}</span>
            {#if site.repo}<span class="repo">{site.repo} · {site.branch}</span>{/if}
            <a href={`/studio/${site.slug}`} data-testid="preview-as-editor">Preview as editor</a>
            <button type="button" data-testid="keys-toggle" onclick={() => void openKeys(site)}>Data view keys</button>
            {#if keysOf === site.origin}
              <div class="keys" data-testid="keys">
                {#if keys.length === 0}
                  <p>No data view of this site uses a key.</p>
                {:else}
                  <ul>
                    {#each keys as one (one.name)}
                      <li data-testid="key-row" data-published={one.published}><code>{one.name}</code> {one.published ? 'published' : 'missing'}</li>
                    {/each}
                  </ul>
                  <label>Paste the matching lines of your local .env<textarea rows="4" data-testid="keys-paste" bind:value={pasted}></textarea></label>
                  <button type="button" class="primary" data-testid="keys-upload" disabled={!pasted.trim()} onclick={() => void uploadKeys(site)}>Upload to Feega (encrypted)</button>
                  <p class="hint">Keys are published to Feega, stored encrypted, and readable by your team only. Content editors never see them, their names or their values: Studio runs each view on the server and sends content editors the rows.</p>
                {/if}
                {#if keyMessage}<p data-testid="keys-message">{keyMessage}</p>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if admin}
    <form onsubmit={register} data-testid="site-form">
      <label>Site address<input name="origin" type="url" required placeholder="https://client.com" bind:value={origin} /></label>
      <label>Repository<input name="repo" required placeholder="owner/repository" bind:value={repo} /></label>
      <label>Branch<input name="branch" required bind:value={branch} /></label>
      <button type="submit" class="primary">Register site</button>
      {#if error}<p class="error" data-testid="site-error">{error}</p>{/if}
    </form>
    {/if}
  </section>

  {#if admin}
  <section data-testid="site-snippet">
    <h2>Add Feega to the site</h2>
    <p>Add this once to every page of the site, or install the Chrome extension instead.</p>
    <pre data-testid="snippet-code">{snippet}</pre>
    <button type="button" data-testid="copy-snippet" onclick={() => navigator.clipboard.writeText(snippet)}>Copy</button>
    <p>The site must also allow Studio to frame it. Send this header: <code>{FRAME_ANCESTORS_HEADER(feegaOrigin)}</code></p>
  </section>
  {/if}

  <section>
    <h2>Content editors</h2>
    <p>Invite a client by email with the <strong>Content editor</strong> role. They sign in and see only Studio for these sites. Content editors are free. <a href={TEAM_PATH} data-testid="invite-clients">Invite content editors</a></p>
  </section>
</div>

<style>
  .page {
    max-width: 720px;
    padding: 32px 24px;
  }

  h1 {
    margin: 0 0 6px;
    font-size: 24px;
    letter-spacing: -0.02em;
  }

  h2 {
    margin: 28px 0 8px;
    font-size: 15px;
  }

  .lead {
    margin: 0;
    opacity: 0.7;
  }

  ul {
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid rgba(128, 128, 128, 0.25);
  }

  .repo {
    opacity: 0.7;
  }

  form {
    display: grid;
    grid-template-columns: 2fr 2fr 1fr;
    gap: 12px;
    margin-top: 16px;
  }

  label {
    display: grid;
    gap: 4px;
    font-size: 12px;
  }

  input {
    padding: 8px 10px;
    border: 1px solid rgba(128, 128, 128, 0.4);
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
  }

  button,
  .primary {
    display: inline-block;
    padding: 8px 14px;
    border: 0;
    border-radius: 999px;
    background: rgba(128, 128, 128, 0.2);
    color: inherit;
    font: inherit;
    text-decoration: none;
    cursor: pointer;
  }

  .primary {
    justify-self: start;
    background: #ff5a1f;
    color: #fff;
    font-weight: 600;
  }

  .error {
    grid-column: 1 / -1;
    margin: 0;
    color: #d63a3a;
  }
</style>
