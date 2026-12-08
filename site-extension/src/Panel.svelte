<script lang="ts">
  import { onMount } from 'svelte';
  import Studio from '@feega/cms-ui/Studio.svelte';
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
  let notice = $derived(stage === Stage.NotRegistered ? `${origin} is not registered for your team. Ask your agency to add it in Feega.` : stage === Stage.Failed ? problem : '');
  let port = $state<SitePort | null>(null);
  let opened: StudioPort | null = null;
  let stopFollowing: () => void = () => undefined;

  async function signInThenStart(): Promise<boolean> {
    const reply = await ask<{ ok: boolean; error?: string }>({ ask: Ask.SignIn });
    if (reply.ok) {
      email = (await ask<AccountReply>({ ask: Ask.Account })).email;

      return true;
    }
    problem = reply.error ?? 'Sign-in failed';
    stage = Stage.Failed;

    return false;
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
    if (!email && !(await keyed()) && !(await signInThenStart())) {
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
    opened = null;
    port = null;
    await start();
  }

  onMount(() => void start());
</script>

<div class="studio">
  <Studio {port} site={origin ? new URL(origin).host : ''} email={email ?? undefined} layout={Layout.Narrow} {route} {notice} onsignout={email ? signOut : undefined} />
</div>

<style>
  .studio {
    display: flex;
    flex-direction: column;
    height: 100vh;
    overflow: hidden;
    background: var(--vscode-editor-background);
    color: var(--ui-text);
    font-family: -apple-system, system-ui, sans-serif;
    font-size: var(--ui-text-md);
  }
</style>
