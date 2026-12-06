<script lang="ts">
  import { onMount } from 'svelte';
  import { _ } from 'svelte-i18n';
  import { apiCall } from '$lib/api/client';
  import { parseDotenv, type Var } from '$lib/cloud-env/vars';
  import { sandboxPathOf } from '$lib/projects/paths';

  type Listed = { key: string; masked: string; updatedAt: string };
  type Reply = { vars?: Listed[]; value?: string; error?: string; key?: string };

  const HTTP_OK = 200;
  const RUNNING = 'running';

  let { project, editor }: { project: string; editor: boolean } = $props();

  const path = $derived(`/api/v1/projects/${project}/env`);

  let vars = $state<Listed[]>([]);
  let loaded = $state(false);
  let problem = $state<string | null>(null);
  let newKey = $state('');
  let newValue = $state('');
  let editing = $state<string | null>(null);
  let editValue = $state('');
  let revealed = $state<Record<string, string>>({});
  let pasted = $state('');
  let importing = $state(false);
  let changed = $state(false);
  let sandboxUp = $state(false);
  let restarting = $state(false);

  function failure(reply: Reply): string {
    const known = reply.error ? `app.env.errors.${reply.error}` : '';
    const text = known ? $_(known, { values: { key: reply.key ?? '' }, default: '' }) : '';

    return text || $_('app.env.errors.generic');
  }

  async function load() {
    const { status, body } = await apiCall<Reply>(path);
    loaded = true;
    if (status !== HTTP_OK) {
      problem = failure(body);
      return;
    }

    vars = body.vars ?? [];
  }

  async function send(method: string, target: string, payload?: unknown): Promise<boolean> {
    problem = null;
    const { status, body } = await apiCall<Reply>(target, { method, headers: { 'content-type': 'application/json' }, ...(payload !== undefined && { body: JSON.stringify(payload) }) });
    if (status !== HTTP_OK) {
      problem = failure(body);
      return false;
    }

    vars = body.vars ?? vars;
    changed = true;

    return true;
  }

  async function save(entries: Var[]): Promise<boolean> {
    return send('PUT', path, { vars: entries });
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (await save([{ key: newKey.trim(), value: newValue }])) {
      newKey = '';
      newValue = '';
    }
  }

  async function update(key: string) {
    if (await save([{ key, value: editValue }])) {
      editing = null;
      editValue = '';
      delete revealed[key];
    }
  }

  async function remove(key: string) {
    await send('DELETE', `${path}?key=${encodeURIComponent(key)}`);
  }

  async function reveal(key: string) {
    if (key in revealed) {
      delete revealed[key];
      return;
    }

    const { status, body } = await apiCall<Reply>(`${path}?reveal=${encodeURIComponent(key)}`);
    if (status === HTTP_OK && body.value !== undefined) {
      revealed[key] = body.value;
    }
  }

  async function edit(key: string) {
    const { status, body } = await apiCall<Reply>(`${path}?reveal=${encodeURIComponent(key)}`);
    editValue = status === HTTP_OK ? (body.value ?? '') : '';
    editing = key;
  }

  async function importBlock() {
    const entries = parseDotenv(pasted);
    if (!entries.length) {
      return;
    }

    importing = true;
    if (await save(entries)) {
      pasted = '';
    }
    importing = false;
  }

  async function watchSandbox() {
    const response = await fetch(`/api/cloud/sandbox/status?project=${project}`).catch(() => null);
    const status = response?.ok ? ((await response.json().catch(() => null)) as { state?: string } | null) : null;
    sandboxUp = status?.state === RUNNING;
  }

  async function restart() {
    restarting = true;
    await fetch('/api/cloud/sandbox/stop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project }) });
    location.assign(sandboxPathOf(project));
  }

  onMount(() => {
    void load();
    void watchSandbox();
  });
</script>

<section class="env" data-testid="env-vars">
  {#if !editor}
    <p class="empty" data-testid="env-view-only">{$_('app.env.viewOnly')}</p>
  {:else}
    <p class="note">{$_('app.env.lead')}</p>

    {#if problem}<p class="problem" role="alert" data-testid="env-problem">{problem}</p>{/if}

    {#if changed}
      <p class="apply" data-testid="env-apply">
        {#if sandboxUp}
          {$_('app.env.restartToApply')}
          <button type="button" class="fd-pill compact" disabled={restarting} onclick={restart} data-testid="env-restart">{$_('app.env.restart')}</button>
        {:else}
          {$_('app.env.nextStart')}
        {/if}
      </p>
    {/if}

    {#if loaded && !vars.length}
      <p class="empty" data-testid="env-empty">{$_('app.env.empty')}</p>
    {:else}
      <ul data-testid="env-list">
        {#each vars as one (one.key)}
          <li data-testid="env-row">
            <code class="key">{one.key}</code>
            {#if editing === one.key}
              <input class="field" type="text" autocomplete="off" spellcheck="false" bind:value={editValue} aria-label={one.key} />
              <span class="row-actions">
                <button type="button" class="fd-pill compact primary" onclick={() => update(one.key)}>{$_('app.env.save')}</button>
                <button type="button" class="fd-pill compact" onclick={() => (editing = null)}>{$_('app.env.cancel')}</button>
              </span>
            {:else}
              <code class="value" data-testid="env-value">{one.key in revealed ? revealed[one.key] : one.masked}</code>
              <span class="row-actions">
                <button type="button" class="fd-pill compact" onclick={() => reveal(one.key)}>{one.key in revealed ? $_('app.env.hide') : $_('app.env.show')}</button>
                <button type="button" class="fd-pill compact" onclick={() => edit(one.key)}>{$_('app.env.edit')}</button>
                <button type="button" class="fd-pill compact" onclick={() => remove(one.key)} data-testid="env-delete">{$_('app.env.delete')}</button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    <form class="add" onsubmit={add}>
      <input class="field" type="text" name="key" placeholder="DATABASE_URL" autocomplete="off" spellcheck="false" bind:value={newKey} aria-label={$_('app.env.name')} />
      <input class="field" type="text" name="value" placeholder={$_('app.env.value')} autocomplete="off" spellcheck="false" bind:value={newValue} aria-label={$_('app.env.value')} />
      <button type="submit" class="fd-pill compact primary" disabled={!newKey.trim()} data-testid="env-add">{$_('app.env.add')}</button>
    </form>

    <div class="paste">
      <h2>{$_('app.env.importTitle')}</h2>
      <textarea class="field" rows="5" placeholder={'DATABASE_URL=postgres://...\nRESEND_API_KEY=re_...'} spellcheck="false" bind:value={pasted} aria-label={$_('app.env.importTitle')}></textarea>
      <button type="button" class="fd-pill compact" disabled={importing || !pasted.trim()} onclick={importBlock} data-testid="env-import">{$_('app.env.import')}</button>
    </div>
  {/if}
</section>

<style>
  .env {
    display: flex;
    flex-direction: column;
    gap: var(--sx-s4);
    width: 100%;
    color: #fff;
  }

  .note,
  .apply {
    margin: 0;
    font-size: 14px;
    line-height: 1.6;
    color: var(--sx-ink-2);
  }

  .apply {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sx-s3);
    color: #fff;
  }

  .problem {
    margin: 0;
    font-size: 14px;
    color: #ff6b6b;
  }

  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    list-style: none;
    overflow: hidden;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--sx-s3);
    padding: 14px 22px;
  }

  li + li {
    border-top: 1px solid var(--sx-line);
  }

  .key {
    flex: none;
    min-width: 160px;
    font-family: var(--sx-mono);
    font-size: 13px;
  }

  .value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-family: var(--sx-mono);
    font-size: 13px;
    color: var(--sx-ink-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-actions {
    display: flex;
    flex: none;
    gap: var(--sx-s2);
  }

  .field {
    flex: 1;
    min-width: 0;
    padding: 8px 12px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-md);
    background: var(--fd-card);
    color: #fff;
    font-family: var(--sx-mono);
    font-size: 13px;
  }

  .field:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .add {
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
  }

  .paste {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sx-s2);
  }

  .paste .field {
    width: 100%;
    resize: vertical;
  }

  h2 {
    margin: var(--sx-s3) 0 0;
    font-size: 18px;
    font-weight: var(--sx-w-body);
    text-transform: lowercase;
  }

  .empty {
    margin: 0;
    padding: 28px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    font-size: 15px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  @media (max-width: 767px) {
    li,
    .add {
      flex-wrap: wrap;
    }

    .key {
      min-width: 0;
    }
  }
</style>
