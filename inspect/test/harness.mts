import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { fileEdits, type ManyAsk } from '../src/host/file-edits.ts';
import { stylingOf } from '../src/host/styling.ts';
import { Attach, startDev } from '../src/host/dev-server.ts';
import { InstallPolicy } from '../src/host/install-policy.ts';
import { ServerState, ToHost, ToView, type EditAsk, type Pick, type PluginAsk } from '../src/messages.ts';
import { pluginCalls } from '../src/host/plugin-calls.ts';
import { RestartWatch } from '../src/host/restart-watch.ts';
import { shownFor, watchServer } from '../src/host/server-watch.ts';
import { inside, liveAtOf, reader } from '@feega/live-edit/live-ask';
import { readProps } from '@feega/live-edit/read-props';
import { diffOf } from '../src/host/diff-preview.ts';
import { Gate, type ApplyAsk, type ReadAsk } from '../src/messages.ts';
import { classIndex, classesAt, classOf } from '../src/host/classes.ts';
import { classImpactOf } from '../src/host/impact.ts';
import { SETTINGS, SettingKey } from '../src/settings.ts';
import type { MotionEdit } from '@feega/live-edit/motion-edit';
import { searchIcons } from '../src/host/icon-search.ts';
import { dataHost } from '../src/host/data/data-host.ts';
import { Audience } from '../src/host/data/data-model.ts';
import { Decision } from '../src/host/content/publish-policy.ts';
import { realPg } from '../src/host/data/pg-port.ts';
import { realHttp } from '../src/host/data/source-http.ts';
import { previewQueue } from '../src/host/icon-previews.ts';
import { breakpointsOf } from '../src/host/breakpoints.ts';
import { themesOf } from '../src/host/themes.ts';
import { commentsHost, type CommentsCloud } from '../src/host/comments.ts';
import type { CommentDraft } from '../src/host/cloud-api.ts';
import { entriesOf, insertAskOf } from '../src/host/library.ts';
import { listRoutes } from '../src/host/project-routes.ts';
import { listComponents } from '../src/host/component-list.ts';
import { usageIndex } from '../src/host/usages.ts';
import { buildCatalog } from '../../packages/library/src/catalog.ts';
import type { AddPlace } from '@feega/live-edit/add-node';
import type { AcpId } from '../src/host/ai/acp-agents.ts';
import { randomUUID } from 'node:crypto';
import { agencyContent } from '../src/host/content/agency-content.ts';
import { copyImage } from '../src/host/image-copy.ts';
import { MediaAttribute, type Placement } from '../src/host/content/agency-types.ts';
import type { BlockKind } from '../src/host/content/blocks.ts';
import { contentHost } from '../src/host/content/content-host.ts';
import { editGate } from '../src/host/share/gate.ts';
import { viewForVisitor } from '../src/host/share/view-filter.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { aiChat, type ChatRecord } from '../src/host/ai/ai-chat.ts';
import { imageStore } from '../src/host/ai/image-store.ts';
import { tmpdir } from 'node:os';
import { Policy } from '../src/host/ai/permission-policy.ts';
import type { AgentEnv } from '../src/host/agents.ts';
import type { ImageRef, OpenAgent, Picture } from '../src/host/ai/agent-session.ts';

const catalog = buildCatalog(fileURLToPath(new URL('../../packages/library/items', import.meta.url)), fileURLToPath(new URL('../../packages/library/tokens.css', import.meta.url)));
const IMAGE_CAP_BYTES = 200 * 1024 * 1024;
const PANEL_PORT = Number(process.env.PANEL_PORT ?? 5999);
const dist = fileURLToPath(new URL('../dist/webview/', import.meta.url));
const launcher = fileURLToPath(new URL('../dist/launcher/', import.meta.url));

const pageHtml = (theme: string) => `<!doctype html><html><head><meta charset="utf-8"><style>body{padding:0 20px}</style><link rel="stylesheet" href="/panel.css">
<style>${theme}</style>
<script>window.acquireVsCodeApi = () => ({ postMessage: (m) => window.toHost(m) });</script>
</head><body class="vscode-dark"><div id="app"></div><script src="/panel.js"></script></body></html>`;

export const DARK = ':root{--vscode-editor-background:#1f1f1f;--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-focusBorder:#0078d4;--vscode-font-family:-apple-system,system-ui,sans-serif}';
export const LIGHT = ':root{--vscode-editor-background:#ffffff;--vscode-foreground:#1f1f1f;--vscode-sideBar-background:#f8f8f8;--vscode-focusBorder:#0078d4;--vscode-font-family:-apple-system,system-ui,sans-serif}';

export type AiOverride = { env: () => AgentEnv; open: OpenAgent };

export type PanelOptions = { content?: 'client' };

const CLIENT = { userId: 'client-1', name: 'Cleo Rossi', role: 'client' as const };
const WEB = 'https://www.feega.app';

export async function openPanel(appRoot: string, theme = DARK, cloud?: CommentsCloud, aiOverride?: AiOverride, options: PanelOptions = {}) {
  const running = await startDev(appRoot, launcher, { log: () => undefined, installing: () => undefined, waiting: () => undefined, install: InstallPolicy.Auto, spawned: () => undefined, signal: new AbortController().signal }, '', Attach.Never);
  if ('refused' in running) {
    throw new Error(running.refused);
  }
  const edits = fileEdits(appRoot);
  const classes = classIndex(appRoot, {});
  const styling = await stylingOf(appRoot);

  const server = createServer(async (req, res) => {
    const name = (req.url ?? '/').slice(1).replace(/\?.*$/, '');
    if (!name || name === 'light') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(pageHtml(name === 'light' ? LIGHT : theme));
      return;
    }
    res.writeHead(200, { 'content-type': name.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(await readFile(join(dist, name)));
  }).listen(PANEL_PORT);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  if (process.env.PROBE) {
    page.on('console', (m) => console.log('console', m.text().slice(0, 800)));
    page.on('pageerror', (e) => console.log('pageerror', e.message));
  }
  const visitor = options.content === 'client' ? CLIENT : null;
  const gate = editGate();
  const refusals: string[] = [];
  const deliver = (m: unknown) => page.evaluate((msg) => window.postMessage(msg, '*'), m);
  const reply = (m: unknown) => {
    if (!visitor) {
      return deliver(m);
    }
    const seen = viewForVisitor(JSON.stringify(m), running.url.replace(/\/$/, ''), visitor, WEB).text;
    return seen ? deliver(JSON.parse(seen)) : undefined;
  };
  let closed = false;
  void watchServer({ started: running, restarts: new RestartWatch(), current: () => !closed, act: (step) => shownFor(step, { info: undefined, output: '', exit: null, upstream: running.upstream, attached: false }).forEach(reply) });
  const picks = new Map<number, (p: Pick | null) => void>();
  const saves: unknown[] = [];
  const copied: string[] = [];
  const comments = commentsHost(cloud, reply);
  const history = () => reply({ kind: ToView.History, changes: edits.history(), canUndo: edits.canUndo(), canRedo: edits.canRedo() });
  const runPlugin = pluginCalls({
    root: appRoot,
    appDir: () => '',
    fetch,
    propose: async (proposal, appDir) => {
      const out = await edits.proposal(proposal, appDir);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '' } : { kind: ToView.Edited, ok: false, reason: out.reason });
      return out;
    }
  });
  let aiPolicy = Policy.Ask;
  let aiStored: ChatRecord[] = [];
  const installedAdapters = new Set<string>();
  const ai = aiOverride
    ? aiChat({
        ...aiOverride,
        root: () => appRoot,
        mcp: () => [],
        images: imageStore({ dir: process.env.CHAT_IMAGES_DIR ?? join(tmpdir(), 'feega-harness-images'), maxBytes: IMAGE_CAP_BYTES }),
        alerts: { raise: async () => undefined, clear: () => undefined },
        confirm: async () => true,
        where: () => `project: ${appRoot}`,
        adapters: { ready: (id) => installedAdapters.has(id), install: async (id) => void installedAdapters.add(id), launch: () => ({ command: process.execPath, args: [] }) },
        post: reply,
        policy: { get: () => aiPolicy, set: (next) => (aiPolicy = next) },
        store: { load: () => aiStored, save: (records) => void (aiStored = records) },
        now: Date.now,
        newId: randomUUID,
        created: () => undefined,
        configured: () => undefined,
        write: async (path, content, agent) => {
          await edits.agentWrite(path, content, agent);
          await history();
        }
      })
    : null;
  const previewIcons = previewQueue(fetch, (name, svg) => reply({ kind: ToView.IconPreview, name, svg }));

  let audience = Audience.Agency;
  const data = dataHost({ root: () => appRoot, fence: () => process.env.DATA_FENCE ?? appRoot, appUrl: () => running.url, post: reply, pg: realPg, http: realHttp, writes: async () => Decision.Auto });
  const agency = agencyContent({ root: appRoot, edits });
  const content = contentHost({ root: appRoot, edits, editsAt: (dir) => fileEdits(dir), git: nodeGit(appRoot), post: reply, today: () => '2026-12-07', author: () => ({ name: CLIENT.name, email: 'cleo@client.example' }) });

  await page.exposeFunction('toHost', async (m: { kind: ToHost; from?: string; to?: string; google?: boolean; family?: string; ask?: EditAsk; id?: number | string; pick?: Pick | null; query?: string; names?: string[]; text?: string; draft?: CommentDraft; at?: string; place?: string }) => {
    if (visitor && !gate.check(visitor, m).ok) {
      refusals.push(m.kind);
      return;
    }
    if (m.kind === ToHost.Data || m.kind === ToHost.DataRun || m.kind === ToHost.DataWrite) {
      await data.handle(m as unknown as Parameters<typeof data.handle>[0], audience);
      return;
    }
    if (await content.handle(m as unknown as Parameters<typeof content.handle>[0])) {
      return;
    }
    if (m.kind === ToHost.Ready) {
      await reply({ kind: ToView.App, url: running.url, styling, prefs: null, breakpoints: await breakpointsOf(appRoot), themes: await themesOf(appRoot) });
      await reply({ kind: ToView.Server, state: ServerState.Running });
      await comments.show();
      await reply({ kind: ToView.Settings, values: Object.fromEntries(SETTINGS.map((r) => [r.key, r.key === SettingKey.Motion && process.env.MOTION_ON ? true : r.fallback])), facts: { version: '0.1.0', framework: 'sveltekit', styling } });
    }
    if (m.kind === ToHost.ContentProbe) {
      const ask = m as unknown as { id: number; at: string; instances: number };
      await reply({ kind: ToView.ContentProbed, id: ask.id, probe: await agency.probe(ask.at, ask.instances) });
    }
    if (m.kind === ToHost.ContentInsert || m.kind === ToHost.ContentMedia) {
      const ask = m as unknown as { at: string; block: BlockKind; placement: Placement; attribute: MediaAttribute; value: string };
      const out = m.kind === ToHost.ContentInsert ? await agency.insert(ask.at, ask.block, ask.placement) : await agency.media(ask.at, ask.attribute, ask.value);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, select: out.selected } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.ContentUpload) {
      const ask = m as unknown as { at: string; name: string; data: string };
      const copiedImage = await copyImage(appRoot, ask.name, Buffer.from(ask.data, 'base64'));
      const out = copiedImage.ok ? await agency.media(ask.at, MediaAttribute.Src, copiedImage.url) : copiedImage;
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: 'written' in out ? out.written : '' } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.AiList) {
      ai?.list();
    }
    if (m.kind === ToHost.AiStart) {
      await ai?.start((m as unknown as { agent: AcpId }).agent);
    }
    if (m.kind === ToHost.AiSend) {
      const sending = m as unknown as { context: string | null; images: Picture[] };
      void ai?.send(m.text!, sending.context, sending.images);
    }
    if (m.kind === ToHost.AiImageGet) {
      await ai?.image((m as unknown as { image: ImageRef }).image);
    }
    if (m.kind === ToHost.AiAnswer) {
      ai?.answer(m.id as string, (m as unknown as { optionId: string | null }).optionId);
    }
    if (m.kind === ToHost.AiMode) {
      await ai?.setMode(m.id as string);
    }
    if (m.kind === ToHost.AiConfig) {
      await ai?.setConfig(m.id as string, (m as unknown as { value: string }).value);
    }
    if (m.kind === ToHost.AiPolicy) {
      ai?.setPolicy((m as unknown as { policy: Policy }).policy);
    }
    if (m.kind === ToHost.AiOpen) {
      ai?.open((m as unknown as { chat: string }).chat);
    }
    if (m.kind === ToHost.AiRename) {
      ai?.rename((m as unknown as { chat: string }).chat, (m as unknown as { title: string }).title);
    }
    if (m.kind === ToHost.AiDelete) {
      await ai?.remove((m as unknown as { chat: string }).chat);
    }
    if (m.kind === ToHost.AiRetry) {
      await ai?.retry();
    }
    if (m.kind === ToHost.AiCancel) {
      await ai?.cancel();
    }
    if (m.kind === ToHost.Picked) {
      picks.get(m.id as number)?.(m.pick ?? null);
    }
    if (m.kind === ToHost.Classes) {
      await reply({ kind: ToView.Classes, view: await classesAt(appRoot, await classes.snapshot(), m.at!) });
    }
    if (m.kind === ToHost.Impact) {
      const ask = (m as unknown as { ask: EditAsk }).ask;
      if (ask.cls) {
        await reply({ kind: ToView.Impact, id: m.id as number, impact: classImpactOf(classOf(await classes.snapshot(), ask.cls)) });
      }
    }
    if (m.kind === ToHost.Edit) {
      classes.invalidate();
      const out = await edits.edit(m.ask!);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, saved: liveAtOf(m.ask!.at), note: out.note } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.MotionScan) {
      await reply({ kind: ToView.Motion, model: await edits.motionScan() });
    }
    if (m.kind === ToHost.MotionEdit) {
      const out = await edits.motion((m as unknown as { edit: MotionEdit }).edit);
      saves.push(out);
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written } : { kind: ToView.Edited, ok: false, reason: out.reason });
      await reply({ kind: ToView.Motion, model: await edits.motionScan() });
    }
    if (m.kind === ToHost.ReadProps) {
      const ask = (m as unknown as { ask: ReadAsk }).ask;
      const usage = liveAtOf(ask.usage);
      const out = usage && inside(appRoot, usage.file) ? await readProps(reader(appRoot), { component: ask.component, usage, which: ask.which }) : null;
      await reply({ kind: ToView.UsageProps, component: ask.component, values: out?.ok ? out.values : {}, dynamic: out?.ok ? out.dynamic : [], spread: out?.ok ? out.spread : false });
    }
    if (m.kind === ToHost.ApplyProps) {
      const { ask, gate } = m as unknown as { ask: ApplyAsk; gate?: Gate };
      const plan = await edits.propsPlan(ask);
      if (gate !== Gate.Apply && plan.ok && plan.cautions.length) {
        await reply({ kind: ToView.PropsPreview, ask, reason: plan.cautions.join('; '), files: diffOf([plan.change, ...plan.others]) });
      } else {
        const out = await edits.applyProps(ask);
        saves.push(out);
        await history();
        await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '', note: out.note } : { kind: ToView.Edited, ok: false, reason: out.reason });
      }
    }
    if (m.kind === ToHost.FontReplace || m.kind === ToHost.FontLoad) {
      const out = m.kind === ToHost.FontReplace ? await edits.replaceFont(m.from!, m.to!, m.google!) : await edits.loadFont(m.family!);
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, note: out.note } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.Structure) {
      const out = await edits.structure(m);
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, select: out.selected } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.LibraryList) {
      await reply({ kind: ToView.Library, items: entriesOf(catalog) });
    }
    if (m.kind === ToHost.Routes) {
      await reply({ kind: ToView.Routes, routes: await listRoutes(appRoot) });
    }
    if (m.kind === ToHost.Components) {
      await reply({ kind: ToView.Components, components: await listComponents(appRoot, async (file) => (await usageIndex(appRoot).usersOf(file)).map((site) => site.file)) });
    }
    if (m.kind === ToHost.LibraryInsert) {
      const ask = insertAskOf(catalog, m.id as string);
      const out = ask.ok ? await edits.library(m.at as string, m.place as AddPlace, ask.item, ask.tokens) : ask;
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '', select: 'selected' in out ? out.selected : undefined } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.StructureMany) {
      const out = await edits.structureMany(m as unknown as ManyAsk);
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: out.written, note: out.note, select: out.selected } : { kind: ToView.Edited, ok: false, reason: out.reason, at: out.at });
    }
    if (m.kind === ToHost.Copy) {
      copied.push(m.text!);
    }
    if (m.kind === ToHost.IconSearch) {
      const found = await searchIcons(appRoot, fetch, m.query!, null);
      await reply({ kind: ToView.IconResults, id: m.id as number, ...found });
    }
    if (m.kind === ToHost.IconPreviews) {
      await previewIcons(m.names!);
    }
    if (m.kind === ToHost.Comments) {
      await comments.show();
    }
    if (m.kind === ToHost.CommentAdd) {
      await comments.add(m.draft!);
    }
    if (m.kind === ToHost.CommentResolve) {
      await comments.resolve(m.id as string);
    }
    if (m.kind === ToHost.Undo || m.kind === ToHost.Revert) {
      const out = await edits.undo();
      await history();
      await reply(out.ok ? { kind: ToView.Edited, ok: true, written: '' } : { kind: ToView.Edited, ok: false, reason: out.reason });
    }
    if (m.kind === ToHost.Plugin) {
      await reply({ kind: ToView.Plugin, id: m.id as number, result: await runPlugin(m.ask as unknown as PluginAsk) });
    }
  });

  await page.goto(`http://127.0.0.1:${PANEL_PORT}/${visitor ? '?content' : ''}`);
  const frame = page.frameLocator('[data-testid=app-frame]');
  await page.locator('.overlay').waitFor({ timeout: 240_000 });

  let nextPick = 0;
  async function pickAt(selector: string): Promise<Pick | null> {
    const target = await frame.locator(selector).first().boundingBox();
    const frameBox = await page.locator('[data-testid=app-frame]').boundingBox();
    const id = ++nextPick;
    const done = new Promise<Pick | null>((resolve) => picks.set(id, resolve));
    await reply({ kind: ToView.Pick, id, x: target!.x - frameBox!.x + 4, y: target!.y - frameBox!.y + 4 });
    return done;
  }

  const close = async () => {
    closed = true;
    await browser.close();
    server.close();
    running.stop();
  };

  const asClient = () => {
    audience = Audience.Client;
  };

  return { page, frame, reply, edits, pickAt, saves, copied, close, styling, url: running.url, refusals, asClient };
}

export type Panel = Awaited<ReturnType<typeof openPanel>>;
export type { Page };
