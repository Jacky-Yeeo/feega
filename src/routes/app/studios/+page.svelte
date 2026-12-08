<script lang="ts">
  import { FRAME_ANCESTORS_HEADER, snippetOf } from '$lib/studio/snippet';
  import { invalidateAll } from '$app/navigation';
  import { onMount } from 'svelte';
  import { apiCall } from '$lib/api/client';
  import { dotenvOf, varsFor } from '$lib/studio/dotenv';

  type Site = { origin: string; slug: string; orgId: string; repo?: string; branch?: string };
  type Team = { orgId: string; canManage: boolean; github: { login: string } | null };
  type Status = { state: 'ready' | 'waiting' | 'unreachable'; snippet: boolean; framing: boolean } | 'checking';
  type Request = { id: string; repo: string; origin: string };
  type KeyState = { name: string; published: boolean };
  type Member = { role: string };
  type Invite = { role: string };

  const DEFAULT_BRANCH = 'main';
  const OK = 200;
  const KEYS_PATH = '/api/v1/site-edit/keys';
  const CONTENT_EDITOR = 'content_editor';
  const STATUS_TEXT = { ready: 'Ready', waiting: 'Waiting for the snippet to go live', unreachable: 'Cannot reach the site' };

  let sites = $state<Site[]>([]);
  let teams = $state<Team[]>([]);
  let requests = $state<Request[]>([]);
  let statuses = $state<Record<string, Status>>({});
  let people = $state<Record<string, number>>({});
  let loaded = $state(false);
  let inviting = $state<string | null>(null);
  let settingsOf = $state<string | null>(null);
  let inviteEmail = $state('');
  let inviteNote = $state('');
  const feegaOrigin = $derived(typeof location === 'undefined' ? 'https://oh.feega.app' : location.origin);
  const snippet = $derived(snippetOf(feegaOrigin));
  let origin = $state('');
  let repo = $state('');
  let branch = $state(DEFAULT_BRANCH);
  let error = $state('');
  let keys = $state<KeyState[]>([]);
  let pasted = $state('');
  let keyMessage = $state('');

  const github = $derived(teams[0]?.github ?? null);
  const admin = $derived(teams.some((team) => team.canManage));
  const seesTeam = $derived(teams.length > 0);

  async function check(site: Site) {
    statuses[site.origin] = 'checking';
    const { body } = await apiCall<Exclude<Status, 'checking'>>(`/api/v1/site-edit/status?origin=${encodeURIComponent(site.origin)}`);
    statuses[site.origin] = body.state ? body : { state: 'unreachable', snippet: false, framing: false };
  }

  async function countPeople(site: Site) {
    const { body } = await apiCall<{ members?: Member[]; invites?: Invite[] }>(`/api/v1/orgs/${site.orgId}/team`);
    const editors = (body.members ?? []).filter((one) => one.role === CONTENT_EDITOR).length + (body.invites ?? []).filter((one) => one.role === CONTENT_EDITOR).length;
    people[site.orgId] = editors;
  }

  async function load() {
    const { body } = await apiCall<{ sites: Site[]; teams: Team[] }>('/api/v1/site-edit/sites');
    sites = body.sites ?? [];
    teams = body.teams ?? [];
    loaded = true;
    sites.forEach((site) => void check(site));
    [...new Map(sites.map((site) => [site.orgId, site])).values()].forEach((site) => void countPeople(site));
    if (teams.length > 0) {
      requests = (await apiCall<{ requests?: Request[] }>('/api/v1/site-edit/admin-requests')).body.requests ?? [];
    }
  }

  async function invite(event: SubmitEvent, site: Site) {
    event.preventDefault();
    const { status, body } = await apiCall<{ error?: string; email_sent?: boolean }>(`/api/v1/orgs/${site.orgId}/team`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'invite', email: inviteEmail.trim(), role: CONTENT_EDITOR }) });
    inviteNote = status === OK ? `Invite sent to ${inviteEmail.trim()}` : (body.error ?? 'Could not send the invite');
    inviteEmail = status === OK ? '' : inviteEmail;
    status === OK && void countPeople(site);
  }

  async function openSettings(site: Site) {
    settingsOf = settingsOf === site.origin ? null : site.origin;
    keyMessage = '';
    pasted = '';
    if (settingsOf) {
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

<svelte:head><title>Studios · Feega</title></svelte:head>

<div class="page">
  <h1>Studios</h1>
  <p class="lead">Invite a client from your editor: open the CMS tab and press Invite client. Feega sets the site up and sends the invite.</p>

  {#each requests as one (one.id)}
    <p class="request" data-testid="admin-request">A teammate asked you to connect GitHub for <strong>{one.repo}</strong>.</p>
  {/each}

  <section data-testid="team-sites">
    {#if !loaded}
      <p>Loading</p>
    {:else if sites.length === 0}
      <p>No studios yet.</p>
    {:else}
      <ul class="sites">
        <li class="head"><span>Studio</span><span>Public site</span><span>Status</span><span>People</span><span>Actions</span></li>
        {#each sites as site (site.origin)}
          {@const status = statuses[site.origin]}
          <li data-testid="site-row">
            <span class="studio">{new URL(site.origin).host}</span>
            <a class="origin" href={site.origin} target="_blank" rel="noreferrer">{site.origin}</a>
            <span class="status" data-testid="site-status" data-state={typeof status === 'object' ? status.state : 'checking'}>
              {#if !status || status === 'checking'}Checking{:else}{STATUS_TEXT[status.state]}{/if}
              {#if status && status !== 'checking' && status.state !== 'ready'}<button type="button" class="link" data-testid="recheck" onclick={() => void check(site)}>Check again</button>{/if}
            </span>
            <span data-testid="site-people">{people[site.orgId] ?? 0}</span>
            <span class="actions">
              <a href={`/studio/${site.slug}`} data-testid="preview-as-editor">Open</a>
              <button type="button" data-testid="invite-toggle" onclick={() => ((inviting = inviting === site.origin ? null : site.origin), (inviteNote = ''))}>Invite</button>
              <button type="button" data-testid="settings-toggle" onclick={() => void openSettings(site)}>Settings</button>
            </span>
            {#if inviting === site.origin}
              <form class="panel" onsubmit={(event) => void invite(event, site)} data-testid="invite-form">
                <label>Client email<input type="email" required bind:value={inviteEmail} /></label>
                <button type="submit" class="primary">Send invite</button>
                {#if inviteNote}<p data-testid="invite-note">{inviteNote}</p>{/if}
              </form>
            {/if}
            {#if settingsOf === site.origin}
              <div class="panel keys" data-testid="keys">
                {#if site.repo}<p class="repo">{site.repo} · {site.branch}</p>{/if}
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
                  <p class="hint">These keys are uploaded encrypted. Your client will never see them.</p>
                {/if}
                {#if keyMessage}<p data-testid="keys-message">{keyMessage}</p>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  {#if seesTeam}
    <details class="advanced" open={loaded && sites.length === 0} data-testid="page-settings">
      <summary>Settings</summary>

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
          <a class="primary" href="/api/cloud/github?next=%2Fapp%2Fstudios" data-testid="connect-github">Connect GitHub</a>
        {/if}
      </section>

      <section>
        <h2>Add a site by hand</h2>
        <form onsubmit={register} data-testid="site-form">
          <label>Site address<input name="origin" type="url" required placeholder="https://client.com" bind:value={origin} /></label>
          <label>Repository<input name="repo" required placeholder="owner/repository" bind:value={repo} /></label>
          <label>Branch<input name="branch" required bind:value={branch} /></label>
          <button type="submit" class="primary">Register site</button>
          {#if error}<p class="error" data-testid="site-error">{error}</p>{/if}
        </form>
      </section>

      <section data-testid="site-snippet">
        <h2>Add Feega to a site by hand</h2>
        <pre data-testid="snippet-code">{snippet}</pre>
        <button type="button" data-testid="copy-snippet" onclick={() => navigator.clipboard.writeText(snippet)}>Copy</button>
        <p>The site must also allow Studio to frame it. Send this header: <code>{FRAME_ANCESTORS_HEADER(feegaOrigin)}</code></p>
      </section>
    </details>
  {/if}
</div>

<style>
  .page {
    max-width: 960px;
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

  .sites > li {
    display: grid;
    grid-template-columns: 1.4fr 2fr 2fr 0.6fr auto;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid rgba(128, 128, 128, 0.25);
  }

  .head {
    opacity: 0.6;
    font-size: 12px;
  }

  .panel {
    grid-column: 1 / -1;
    display: grid;
    gap: 8px;
  }

  .actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .link {
    padding: 0 0 0 8px;
    background: none;
    text-decoration: underline;
  }

  .status[data-state='ready'] {
    color: #1f9d55;
  }

  .request {
    padding: 8px 12px;
    border-radius: 8px;
    background: rgba(255, 90, 31, 0.12);
  }

  .advanced summary {
    cursor: pointer;
    margin-top: 24px;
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
