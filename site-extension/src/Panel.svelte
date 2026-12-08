<script lang="ts">
  import { onMount } from 'svelte';
  import CmsSite from '@feega/cms-ui/CmsSite.svelte';
  import { Layout, type SitePort } from '@feega/cms-ui/port';
  import { Surface } from '@feega/site-text/service';
  import { webPort, type StudioPort } from '$lib/studio/web-port';
  import { Ask, SITES_PATH, type AccountReply, type ApiReply, type SiteInfo } from './protocol';
  import { Stage } from './panel-stage';
  import { followTab, goTo, inject, targetTab } from './tabs';

  const NO_ACCESS = 'Click the Feega Studio icon on the page you want to edit.';

  const ask = <T,>(request: object): Promise<T> => chrome.runtime.sendMessage(request);

  let stage = $state(Stage.Loading);
  let email = $state<string | null>(null);
  let origin = $state('');
  let route = $state('/');
  let problem = $state('');
  let port = $state<SitePort | null>(null);
  let opened: StudioPort | null = null;
  let stopFollowing: () => void = () => undefined;

  async function signIn() {
    problem = '';
    const reply = await ask<{ ok: boolean; error?: string }>({ ask: Ask.SignIn });
    reply.ok ? await start() : (problem = reply.error ?? 'Sign-in failed');
  }

  async function start() {
    stage = Stage.Loading;
    const account = await ask<AccountReply>({ ask: Ask.Account });
    email = account.email;
    const tab = await targetTab(new URLSearchParams(location.search).get('tab'));
    if (!tab.url) {
      problem = NO_ACCESS;
      stage = Stage.Failed;
      return;
    }
    const url = new URL(tab.url);
    origin = url.origin;
    route = url.pathname;
    if (!email && !(await keyed())) {
      stage = Stage.SignedOut;
      return;
    }
    const sites = await call(SITES_PATH);
    if (sites.status !== 200) {
      problem = sites.body.error ?? 'Cannot load your sites';
      stage = Stage.Failed;
      return;
    }
    if (!(sites.body.sites as SiteInfo[]).some((site) => site.origin === origin)) {
      stage = Stage.NotRegistered;
      return;
    }
    await inject(tab.id);
    opened = webPort({
      origin,
      surface: Surface.Chrome,
      call,
      post: (message) => void chrome.tabs.sendMessage(tab.id, { ask: Ask.Relay, message }),
      listen: (handler) => {
        const hear = (request: { ask?: string; message?: unknown }, sender: { tab?: { id?: number } }) => request.ask === Ask.FromPage && sender.tab?.id === tab.id && handler(request.message);
        chrome.runtime.onMessage.addListener(hear);

        return () => chrome.runtime.onMessage.removeListener(hear);
      },
      show: async (url) => {
        const here = new URL((await targetTab(String(tab.id))).url);
        if (`${here.origin}${here.pathname}` !== url) {
          await goTo(tab.id, url);
        }
        opened?.loaded();
      }
    });
    opened.openPage(route);
    stopFollowing();
    stopFollowing = followTab(tab.id, origin, () => opened?.at() ?? '/', (next) => {
      void inject(tab.id).then(() => {
        opened?.follow(next);
        opened?.loaded();
      });
    });
    port = opened;
    stage = Stage.Ready;
  }

  const call = (path: string, init?: RequestInit) => ask<ApiReply>({ ask: Ask.Api, path, init: init && { method: init.method, body: init.body as string } });

  async function keyed(): Promise<boolean> {
    const stored = (await chrome.storage.local.get('feega-site-editor'))['feega-site-editor'];

    return Boolean(stored?.key);
  }

  async function signOut() {
    await ask({ ask: Ask.SignOut });
    port = null;
    await start();
  }

  onMount(() => void start());
</script>

<div class="panel">
  <header>
    <strong>Feega</strong>
    <span class="who" data-testid="account">{email ?? ''}</span>
    {#if email}<button type="button" class="quiet" onclick={signOut}>Sign out</button>{/if}
  </header>

  {#if stage === Stage.Loading}
    <p class="note">Loading</p>
  {:else if stage === Stage.SignedOut}
    <div class="gate">
      <h1>Edit your site</h1>
      <p>Sign in with the account your agency invited.</p>
      <button type="button" class="primary" data-testid="sign-in" onclick={signIn}>Sign in</button>
      {#if problem}<p class="error">{problem}</p>{/if}
    </div>
  {:else if stage === Stage.NotRegistered}
    <div class="gate" data-testid="not-registered">
      <h1>Not your site yet</h1>
      <p>{origin} is not registered for your team. Ask your agency to add it in Feega.</p>
    </div>
  {:else if stage === Stage.Failed}
    <div class="gate"><p class="error" data-testid="failed">{problem}</p></div>
  {:else if port}
    <div class="site"><CmsSite {port} layout={Layout.Narrow} {route} /></div>
  {/if}
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    height: 100vh;
    background: #fff;
    color: var(--ui-text);
    font-family: system-ui, sans-serif;
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .who {
    flex: 1;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .site {
    flex: 1;
    min-height: 0;
  }

  .gate,
  .note {
    padding: 24px 18px;
  }

  h1 {
    margin: 0 0 6px;
    font-size: 18px;
  }

  .primary,
  .quiet {
    border: 0;
    border-radius: 999px;
    font: inherit;
    cursor: pointer;
  }

  .primary {
    padding: 8px 18px;
    background: var(--ui-accent);
    color: #fff;
    font-weight: 600;
  }

  .quiet {
    padding: 4px 10px;
    background: var(--ui-divider);
    color: var(--ui-text);
    font-size: 12px;
  }

  .error {
    color: #d63a3a;
  }
</style>
