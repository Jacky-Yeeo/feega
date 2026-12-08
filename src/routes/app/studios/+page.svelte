<script lang="ts">
  import { FRAME_ANCESTORS_HEADER, snippetOf } from '$lib/studio/snippet';
  import { invalidateAll } from '$app/navigation';
  import { onMount } from 'svelte';
  import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
  import * as Dialog from '$lib/components/ui/dialog';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import { apiCall } from '$lib/api/client';
  import { dotenvOf, varsFor } from '$lib/studio/dotenv';

  type Site = { origin: string; slug: string; orgId: string; repo?: string; branch?: string; root?: string };
  type Team = { orgId: string; canManage: boolean; github: { login: string } | null };
  type Status = { state: 'ready' | 'waiting' | 'unreachable'; snippet: boolean; framing: boolean } | 'checking';
  type Request = { id: string; repo: string; origin: string };
  type KeyState = { name: string; published: boolean };
  type Member = { role: string; name?: string | null; email: string; avatarUrl?: string | null };
  type Invite = { role: string; email: string };
  type Person = { label: string; avatar: string | null };
  type Panel = { kind: 'invite' | 'settings' | 'remove'; site: Site } | { kind: 'create' };

  const DEFAULT_BRANCH = 'main';
  const OK = 200;
  const SITES_PATH = '/api/v1/site-edit/sites';
  const KEYS_PATH = '/api/v1/site-edit/keys';
  const CONTENT_EDITOR = 'content_editor';
  const STATUS_TEXT = { ready: 'Ready', waiting: 'Waiting for the snippet', unreachable: 'Not set up' };
  const AVATARS_SHOWN = 3;
  const DOCS_URL = 'https://docs.feega.app/more/invite-client/';
  const SKELETONS = [0, 1, 2];

  let sites = $state<Site[]>([]);
  let teams = $state<Team[]>([]);
  let requests = $state<Request[]>([]);
  let statuses = $state<Record<string, Status>>({});
  let people = $state<Record<string, Person[]>>({});
  let loaded = $state(false);
  let panel = $state<Panel | null>(null);
  let menuHost = $state<HTMLElement | null>(null);
  let inviteEmail = $state('');
  let inviteNote = $state('');
  const feegaOrigin = $derived(typeof location === 'undefined' ? 'https://oh.feega.app' : location.origin);
  const snippet = $derived(snippetOf(feegaOrigin));
  let origin = $state('');
  let repo = $state('');
  let branch = $state(DEFAULT_BRANCH);
  let root = $state('');
  let edit = $state({ origin: '', repo: '', branch: '', root: '' });
  let editNote = $state('');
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
    const members = (body.members ?? []).filter((one) => one.role === CONTENT_EDITOR).map((one) => ({ label: one.name || one.email, avatar: one.avatarUrl ?? null }));
    const invited = (body.invites ?? []).filter((one) => one.role === CONTENT_EDITOR).map((one) => ({ label: one.email, avatar: null }));
    people[site.orgId] = [...members, ...invited];
  }

  async function load() {
    const { body } = await apiCall<{ sites: Site[]; teams: Team[] }>(SITES_PATH);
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

  function openInvite(site: Site) {
    inviteNote = '';
    panel = { kind: 'invite', site };
  }

  async function openSettings(site: Site) {
    keyMessage = '';
    editNote = '';
    pasted = '';
    keys = [];
    edit = { origin: site.origin, repo: site.repo ?? '', branch: site.branch ?? DEFAULT_BRANCH, root: site.root ?? '' };
    panel = { kind: 'settings', site };
    const { body } = await apiCall<{ keys?: KeyState[]; error?: string }>(`${KEYS_PATH}?origin=${encodeURIComponent(site.origin)}`);
    keys = body.keys ?? [];
    keyMessage = body.error ?? '';
  }

  async function saveSettings(event: SubmitEvent, site: Site) {
    event.preventDefault();
    editNote = '';
    const body = { origin: edit.origin.trim(), repo: edit.repo.trim(), branch: edit.branch.trim(), root: edit.root.trim(), previous: site.origin };
    const { status, body: reply } = await apiCall<{ error?: string }>(SITES_PATH, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (status !== OK) {
      editNote = reply.error ?? 'Could not save the settings';
      return;
    }
    panel = null;
    await load();
  }

  async function removeStudio(site: Site) {
    const { status, body } = await apiCall<{ error?: string }>(SITES_PATH, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: site.origin }) });
    if (status !== OK) {
      editNote = body.error ?? 'Could not remove the studio';
      panel = { kind: 'settings', site };
      return;
    }
    panel = null;
    await load();
  }

  function hostOf(site: Site) {
    return new URL(site.origin).host;
  }

  function initialOf(label: string) {
    return label.trim().charAt(0).toUpperCase();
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

  function openCreate() {
    error = '';
    panel = { kind: 'create' };
  }

  async function register(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    const { status, body } = await apiCall<{ error?: string }>(SITES_PATH, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: origin.trim(), repo: repo.trim(), branch: branch.trim(), root: root.trim() }) });
    if (status !== OK) {
      error = body.error ?? 'Could not register the site';
      return;
    }
    origin = '';
    repo = '';
    root = '';
    panel = null;
    await load();
  }

  async function disconnect() {
    await fetch('/api/cloud/github/logout', { method: 'POST' });
    await load();
    await invalidateAll();
  }

  onMount(() => {
    menuHost = document.querySelector<HTMLElement>('.fd .menu-host');
    void load();
  });
</script>

<svelte:head><title>Studios · Feega</title></svelte:head>

<div class="page" data-testid="studios">
  <AppHead title="Studios" lead="Sites your clients edit without touching code.">
    {#snippet actions()}
      {#if admin}<button type="button" class="primary new" data-testid="new-studio" onclick={openCreate}>New studio</button>{/if}
    {/snippet}
  </AppHead>

  {#each requests as one (one.id)}
    <p class="request" data-testid="admin-request">A teammate asked you to connect GitHub for <strong>{one.repo}</strong>.</p>
  {/each}

  <section data-testid="team-sites">
    {#if !loaded}
      <div class="grid" aria-busy="true">
        {#each SKELETONS as one (one)}
          <div class="card skeleton"><div class="preview"></div><div class="body"></div></div>
        {/each}
      </div>
    {:else if sites.length === 0}
      <div class="empty" data-testid="studios-empty">
        <h2>No studios yet</h2>
        <p>Hand a site off to a client and it shows up here.</p>
        <ol>
          <li>Open the project in the Feega editor.</li>
          <li>Press <strong>Handoff</strong> in the top bar.</li>
          <li>Add your client's email. Feega sets the site up and sends the invite.</li>
        </ol>
        <a class="docs" href={DOCS_URL} target="_blank" rel="noreferrer">how to hand off a site</a>
      </div>
    {:else}
      <div class="grid">
        {#each sites as site (site.origin)}
          {@const status = statuses[site.origin]}
          {@const state = typeof status === 'object' ? status.state : 'checking'}
          {@const team = people[site.orgId] ?? []}
          <article class="card" data-testid="site-row">
            <a class="preview" href={`/studio/${site.slug}`} tabindex="-1" aria-hidden="true">
              <span class="thumb">
                <img src={`${site.origin}/favicon.ico`} alt="" loading="lazy" onerror={(event) => ((event.currentTarget as HTMLElement).style.display = 'none')} />
                <span class="host">{hostOf(site)}</span>
              </span>
            </a>
            <div class="body">
              <h2 title={hostOf(site)}>{hostOf(site)}</h2>
              <a class="origin" href={site.origin} target="_blank" rel="noreferrer">{site.origin}</a>
              <div class="line">
                <span class="status" data-testid="site-status" data-state={state}>
                  <span class="dot"></span>
                  {#if state === 'checking'}Checking{:else}{STATUS_TEXT[state]}{/if}
                </span>
                {#if state === 'waiting' || state === 'unreachable'}
                  <button type="button" class="link" data-testid="recheck" onclick={() => void check(site)}>Check again</button>
                {/if}
              </div>
              <div class="people">
                <span class="faces">
                  {#each team.slice(0, AVATARS_SHOWN) as person (person.label)}
                    <span class="face" title={person.label}>
                      {#if person.avatar}<img src={person.avatar} alt="" referrerpolicy="no-referrer" />{:else}{initialOf(person.label)}{/if}
                    </span>
                  {/each}
                </span>
                <span class="count"><span data-testid="site-people">{team.length}</span> {team.length === 1 ? 'person' : 'people'}</span>
              </div>
              <div class="actions">
                <a class="open" href={`/studio/${site.slug}`} data-testid="preview-as-editor">Open</a>
                <button type="button" class="ghost" data-testid="invite-toggle" onclick={() => openInvite(site)}>Invite</button>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger class="more" aria-label="More" data-testid="settings-toggle"><EllipsisIcon size={18} /></DropdownMenu.Trigger>
                  <DropdownMenu.Content align="end" class="fd-menu" portalProps={{ to: menuHost ?? undefined }}>
                    <DropdownMenu.Item onSelect={() => void openSettings(site)}><span class="entry">Settings</span></DropdownMenu.Item>
                    <DropdownMenu.Item onSelect={() => void check(site)}><span class="entry">Check again</span></DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Root>
              </div>
            </div>
          </article>
        {/each}
        {#if admin}
          <button type="button" class="card add" data-testid="new-studio-card" onclick={openCreate}>
            <span class="plus">+</span>
            <span>New studio</span>
          </button>
        {/if}
      </div>
    {/if}
  </section>

  {#if seesTeam}
    <details class="advanced" data-testid="page-settings">
      <summary>Settings</summary>

      <section data-testid="team-github">
        <h2>GitHub</h2>
        {#if !loaded}
          <p>Loading</p>
        {:else if github}
          <p data-testid="github-connected">Connected as <strong>{github.login}</strong>. Every change is committed with this connection. Content editors never connect GitHub.</p>
          {#if admin}<button type="button" class="ghost" onclick={disconnect}>Disconnect</button>{/if}
        {:else if !admin}
          <p data-testid="github-missing">Your team has not connected GitHub yet. Ask an owner or admin to connect it.</p>
        {:else}
          <p>Connect GitHub once for your whole team. Content editors never connect their own.</p>
          <a class="primary" href="/api/cloud/github?next=%2Fapp%2Fstudios" data-testid="connect-github">Connect GitHub</a>
        {/if}
      </section>

      <section data-testid="site-snippet">
        <h2>Add Feega to a site by hand</h2>
        <pre data-testid="snippet-code">{snippet}</pre>
        <button type="button" class="ghost" data-testid="copy-snippet" onclick={() => navigator.clipboard.writeText(snippet)}>Copy</button>
        <p>The site must also allow Studio to frame it. Send this header: <code>{FRAME_ANCESTORS_HEADER(feegaOrigin)}</code></p>
      </section>
    </details>
  {/if}
</div>

<Dialog.Root open={panel !== null} onOpenChange={(next) => !next && (panel = null)}>
  <Dialog.Content class="fd-dialog studios-dialog" portalProps={{ to: menuHost ?? undefined }}>
    {#if panel?.kind === 'invite'}
      {@const site = panel.site}
      <div class="dialog-head">
        <Dialog.Title>Invite a client</Dialog.Title>
        <Dialog.Description>{hostOf(site)}</Dialog.Description>
      </div>
      <form class="stack" onsubmit={(event) => void invite(event, site)} data-testid="invite-form">
        <label>Client email<input type="email" required bind:value={inviteEmail} /></label>
        <button type="submit" class="primary">Send invite</button>
        {#if inviteNote}<p class="note" data-testid="invite-note">{inviteNote}</p>{/if}
      </form>
    {:else if panel?.kind === 'settings'}
      {@const site = panel.site}
      <div class="dialog-head">
        <Dialog.Title>Settings</Dialog.Title>
        <Dialog.Description>{hostOf(site)}</Dialog.Description>
      </div>
      {#if site.repo !== undefined}
        <form class="stack" onsubmit={(event) => void saveSettings(event, site)} data-testid="settings-form">
          <label>Site address<input name="origin" type="text" inputmode="url" required placeholder="client.com" bind:value={edit.origin} /></label>
          <label>Repository<input name="repo" required placeholder="owner/repository" bind:value={edit.repo} /></label>
          <label>Branch<input name="branch" required bind:value={edit.branch} /></label>
          <label>Folder (optional)<input name="root" placeholder="landing" bind:value={edit.root} /><span class="hint">For repos with several apps.</span></label>
          <button type="submit" class="primary" data-testid="settings-save">Save</button>
          {#if editNote}<p class="error" data-testid="settings-error">{editNote}</p>{/if}
        </form>
      {/if}
      {#if keys.length > 0}
        <div class="stack" data-testid="keys">
          <h3>Keys</h3>
          <ul class="keylist">
            {#each keys as one (one.name)}
              <li data-testid="key-row" data-published={one.published}><code>{one.name}</code> {one.published ? 'published' : 'missing'}</li>
            {/each}
          </ul>
          <label>Paste the matching lines of your local .env<textarea rows="4" data-testid="keys-paste" bind:value={pasted}></textarea></label>
          <button type="button" class="primary" data-testid="keys-upload" disabled={!pasted.trim()} onclick={() => void uploadKeys(site)}>Upload to Feega (encrypted)</button>
          <p class="hint">These keys are uploaded encrypted. Your client will never see them.</p>
        </div>
      {/if}
      {#if keyMessage}<p class="note" data-testid="keys-message">{keyMessage}</p>{/if}
      {#if site.repo !== undefined}
        <div class="danger">
          <button type="button" class="remove" data-testid="remove-studio" onclick={() => (panel = { kind: 'remove', site })}>Remove studio</button>
        </div>
      {/if}
    {:else if panel?.kind === 'create'}
      <div class="dialog-head">
        <Dialog.Title>New studio</Dialog.Title>
        <Dialog.Description>Handoff in the editor does this automatically.</Dialog.Description>
      </div>
      <form class="stack" onsubmit={register} data-testid="site-form">
        <label>Site address<input name="origin" type="text" inputmode="url" required placeholder="client.com" bind:value={origin} /></label>
        <label>Repository<input name="repo" required placeholder="owner/repository" bind:value={repo} /></label>
        <label>Branch<input name="branch" required bind:value={branch} /></label>
        <label>Folder (optional)<input name="root" placeholder="landing" bind:value={root} /><span class="hint">For repos with several apps.</span></label>
        <button type="submit" class="primary">Create studio</button>
        {#if error}<p class="error" data-testid="site-error">{error}</p>{/if}
      </form>
    {:else if panel?.kind === 'remove'}
      {@const site = panel.site}
      <div class="dialog-head">
        <Dialog.Title>Remove {hostOf(site)}?</Dialog.Title>
        <Dialog.Description>Your client loses access to this site in Studio. Its unpublished drafts and scheduled publishes are removed. The content in the repository stays as it is.</Dialog.Description>
      </div>
      <div class="confirm">
        <button type="button" class="ghost" onclick={() => (panel = { kind: 'settings', site })}>Cancel</button>
        <button type="button" class="remove solid" data-testid="remove-confirm" onclick={() => void removeStudio(site)}>Remove studio</button>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<style>
  .new {
    white-space: nowrap;
  }

  .add {
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 160px;
    border-style: dashed;
    color: var(--sx-ink-2);
    font: inherit;
    cursor: pointer;
  }

  .plus {
    font-size: 28px;
    line-height: 1;
  }

  .danger {
    padding-top: 12px;
    border-top: 1px solid var(--sx-line);
  }

  .remove {
    padding: 8px 14px;
    border: 1px solid var(--fd-danger, #d33);
    border-radius: var(--sx-radius-md);
    background: transparent;
    color: var(--fd-danger, #d33);
    font: inherit;
    cursor: pointer;
  }

  .remove.solid {
    background: var(--fd-danger, #d33);
    color: #fff;
  }

  .confirm {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
  }

  .page {
    min-width: 0;
  }

  h2 {
    margin: 0;
  }

  .request {
    margin: 0 0 14px;
    padding: 12px 16px;
    border-radius: var(--sx-radius-md);
    background: var(--sx-tint-accent);
    font-size: 14px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
    gap: 14px;
  }

  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
  }

  .preview {
    display: block;
    aspect-ratio: 16 / 9;
    border-bottom: 1px solid var(--sx-line);
    background: linear-gradient(135deg, var(--sx-tint-blue), var(--sx-tint-accent));
    color: #fff;
    text-decoration: none;
  }

  .thumb {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: 100%;
    padding: 0 16px;
  }

  .thumb img {
    width: 40px;
    height: 40px;
    border-radius: var(--sx-radius-md);
    object-fit: contain;
  }

  .host {
    max-width: 100%;
    overflow: hidden;
    font-family: var(--sx-mono);
    font-size: 13px;
    color: var(--sx-ink-2);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    padding: 16px;
  }

  .card h2 {
    overflow: hidden;
    font-size: 22px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.1;
    text-overflow: ellipsis;
    text-transform: lowercase;
    white-space: nowrap;
  }

  .origin {
    overflow: hidden;
    font-family: var(--sx-mono);
    font-size: 12px;
    color: var(--sx-ink-3);
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--sx-pill);
    font-size: 13px;
    text-transform: lowercase;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--sx-ink-3);
  }

  .status[data-state='ready'] .dot {
    background: var(--sx-blue);
  }

  .status[data-state='waiting'] .dot {
    background: var(--sx-accent);
  }

  .link {
    padding: 8px 0;
    border: 0;
    background: none;
    color: var(--sx-ink-2);
    font: inherit;
    font-size: 13px;
    text-decoration: underline;
    text-transform: lowercase;
    cursor: pointer;
  }

  .people {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 28px;
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  .faces {
    display: flex;
  }

  .face {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin-left: -8px;
    overflow: hidden;
    border: 2px solid var(--fd-card);
    border-radius: 50%;
    background: var(--sx-blue);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
  }

  .face:first-child {
    margin-left: 0;
  }

  .face img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: auto;
    padding-top: 6px;
  }

  .open,
  .ghost,
  .primary,
  .docs,
  .actions :global(.more) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    padding: 0 14px;
    border: 1px solid rgb(255 255 255 / 0.3);
    border-radius: 999px;
    background: none;
    color: #fff;
    font: inherit;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-decoration: none;
    text-transform: lowercase;
    white-space: nowrap;
    cursor: pointer;
    transition: border-color 150ms var(--fd-ease);
  }

  .ghost:hover,
  .actions :global(.more:hover),
  .docs:hover {
    border-color: #fff;
  }

  .open,
  .primary {
    border-color: transparent;
    background: var(--sx-blue);
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .actions :global(.more) {
    width: 40px;
    margin-left: auto;
    padding: 0;
  }

  .open:focus-visible,
  .ghost:focus-visible,
  .primary:focus-visible,
  .link:focus-visible,
  .actions :global(.more:focus-visible) {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .entry {
    display: block;
    color: inherit;
    text-transform: lowercase;
  }

  .skeleton .preview {
    background: var(--sx-pill);
  }

  .skeleton .body {
    min-height: 190px;
  }

  .empty {
    max-width: 560px;
    padding: 28px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
  }

  .empty h2 {
    font-size: 26px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    text-transform: lowercase;
  }

  .empty p {
    margin: 10px 0 0;
    color: var(--sx-ink-2);
  }

  .empty ol {
    margin: 16px 0 22px;
    padding-left: 20px;
    list-style: decimal;
    color: var(--sx-ink-2);
    line-height: 1.7;
  }

  .advanced {
    margin-top: 32px;
    padding: 4px 20px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
  }

  .advanced summary {
    display: flex;
    align-items: center;
    min-height: 48px;
    font-size: 15px;
    text-transform: lowercase;
    cursor: pointer;
  }

  .advanced section {
    padding-bottom: 20px;
  }

  .advanced h2 {
    margin: 12px 0 8px;
    font-size: 17px;
    text-transform: lowercase;
  }

  .advanced p {
    color: var(--sx-ink-2);
    font-size: 14px;
  }

  pre {
    overflow-x: auto;
    padding: 12px;
    border-radius: var(--sx-radius-md);
    background: var(--sx-pill);
    font-size: 12px;
  }

  code {
    overflow-wrap: anywhere;
  }

  .stack {
    display: grid;
    gap: 12px;
  }

  .stack .primary {
    justify-self: start;
  }

  .dialog-head {
    display: grid;
    gap: 4px;
  }

  .note,
  .hint {
    margin: 0;
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  .keylist {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
  }

  label {
    display: grid;
    gap: 6px;
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  input,
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--sx-line-strong);
    border-radius: var(--sx-radius-md);
    background: transparent;
    color: #fff;
    font: inherit;
  }

  input:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 1px;
  }

  .error {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--sx-accent);
  }
</style>
