import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import WebSocket from 'ws';
import { newSid } from '../../packages/share-protocol/src/sid';
import { MessageKind, StepKind, StepStatus, type AgentMessage, type AgentStep } from '../../inspect/src/agent-steps';
import { editorServer, type EditorServer } from '../../inspect/src/host/editor-server';
import { memoryAccountStore } from '../../inspect/src/host/account';
import { memoryOnboardingStore } from '../../inspect/src/host/onboarding';
import type { Platform } from '../../inspect/src/host/platform';
import { inspectSession } from '../../inspect/src/host/session';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { AgentAsk, SOCKET_PATH, ShareState, ToHost, ToView, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { liveOf } from '../../src/lib/server/mcp/live';
import { AuditResult, Phase, Surface, type Asker, type AuditEntry, type ProjectInfo } from '../../src/lib/server/mcp/ports';
import { relayAsker } from '../../src/lib/server/mcp/relay-ask';
import { buildServer } from '../../src/lib/server/mcp/tools';
import { BOOT_MS, HOUR_S, LOOPBACK, SECRET, WAIT_MS, bootRelay, cookieOf, openVisitor, token, until, type Relay, type Visitor } from './rig';

const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const HERO = 'src/components/Hero.tsx';
const LONG = 'Edit your app visually, in the codebase you already have';
const SHORT = 'Edit your app visually';
const ORG = 'org-1';
const PROJECT: ProjectInfo = { id: 'p1', orgId: ORG, name: 'traidue', repo: 'acme/traidue', branch: 'main', lastEditedAt: null, lastEditedBy: null };

const send = (visitor: Visitor, message: HostMessage) => visitor.socket.send(JSON.stringify(message));
const heard = (visitor: Visitor): ViewMessage[] => visitor.inbox.map((text) => JSON.parse(text) as ViewMessage);
const stepsOf = (visitor: Visitor): AgentStep[] => heard(visitor).flatMap((m) => (m.kind === ToView.AgentStep && 'step' in m.entry ? [m.entry.step] : []));
const messagesOf = (visitor: Visitor): AgentMessage[] => heard(visitor).flatMap((m) => (m.kind === ToView.AgentStep && 'message' in m.entry ? [m.entry.message] : []));

describe('the /mcp tools of Claude, through the real relay, on the real host, watched by the Cloud editor', () => {
  let relay: Relay;
  let editor: EditorServer;
  let root: string;
  let panel: Visitor;
  let ada: Visitor;
  let claude: Client;
  const audit: AuditEntry[] = [];
  const sid = newSid();
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = (await claude.callTool({ name, arguments: { project: 'traidue', ...args } })) as { isError?: boolean; content: { text?: string }[] };

    return { error: Boolean(result.isError), text: result.content.map((part) => part.text ?? '').join('') };
  };

  beforeAll(async () => {
    relay = await bootRelay();
    root = mkdtempSync(join(tmpdir(), 'feega-mcp-e2e-'));
    cpSync(FIXTURE, root, { recursive: true });
    writeFileSync(join(root, HERO), `import './Hero.css';\n\nexport function Hero() {\n  return <section className="hero">${LONG}</section>;\n}\n`);
    mkdirSync(join(root, 'src/pages/wiki/[lang]'), { recursive: true });
    writeFileSync(join(root, 'src/pages/index.tsx'), 'export default () => null;\n');
    writeFileSync(join(root, 'src/pages/wiki/[lang]/[slug].tsx'), 'export default () => null;\n');
    editor = await editorServer(root, 0);
    const api = {
      startSession: async () => ({ id: sid, url: `http://${sid}.localhost:${relay.port}`, hostToken: await token(sid, 'host', 'host-1', 'Host'), expiresAt: new Date(Date.now() + HOUR_S * 1000).toISOString() }),
      closeSession: async () => ({ snapshotUploadUrl: '' }),
      setMember: async () => undefined,
      heartbeat: async () => ({ ok: true }),
      profileName: async () => 'Host'
    };
    const { share } = cloudShare({ api: api as never, relayUrl: `ws://${LOOPBACK}:${relay.port}/host`, send: fetch, editorUrl: async () => editor.url });
    const platform = {
      version: '1',
      launcher: '',
      send: editor.transport.send,
      receive: editor.transport.receive,
      settings: () => ({}),
      stored: () => undefined,
      store: async () => undefined,
      log: () => undefined,
      account: memoryAccountStore(),
      onboarding: memoryOnboardingStore(),
      watchFiles: () => ({ dispose: () => undefined }),
      share
    } as unknown as Platform;
    inspectSession(platform, root);

    const port = new URL(editor.url).port;
    const socket = new WebSocket(`ws://${LOOPBACK}:${port}${SOCKET_PATH}`, { headers: { origin: `http://${LOOPBACK}:${port}` } });
    panel = { socket, inbox: [] };
    socket.on('message', (data) => panel.inbox.push(String(data)));
    await new Promise<void>((resolve) => socket.on('open', () => resolve()));
    send(panel, { kind: ToHost.ShareStart, name: 'Landing' });
    await until(() => heard(panel).find((m) => m.kind === ToView.Share && m.state === ShareState.Live));
    ada = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));

    const place = { surface: Surface.Relay, seenAt: new Date().toISOString(), session: sid };
    const asking = relayAsker({ secret: SECRET, base: `http://${LOOPBACK}:${relay.port}`, send: fetch, now: Date.now });
    const server = buildServer(
      {
        projects: { list: async () => [PROJECT], find: async (_orgs, ref) => (ref === PROJECT.name ? PROJECT : null), presence: async () => [] },
        repo: { read: async () => '', edit: async () => ({ commitUrl: '' }) },
        live: liveOf({ places: async () => [place], askers: { [Surface.Relay]: asking, [Surface.Cloud]: (async () => Promise.reject(new Error('no browser'))) as Asker } }),
        cloud: { link: async () => ({ ok: false, reason: 'unused' }), liveLink: () => '' },
        sandbox: { status: async () => ({ phase: Phase.Awake, failure: null }), open: async () => ({ ok: true, paused: null }) },
        clock: { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
        audit: { record: async (entry) => void audit.push(entry) }
      },
      { userId: 'user-9', orgIds: [ORG], editOrgIds: [ORG], client: 'Claude' }
    );
    const [near, far] = InMemoryTransport.createLinkedPair();
    claude = new Client({ name: 'claude', version: '0.0.0' });
    await Promise.all([server.connect(far), claude.connect(near)]);
  }, BOOT_MS + WAIT_MS * 3);

  afterAll(async () => {
    [panel, ada].forEach((visitor) => visitor?.socket.terminate());
    await editor?.close();
    relay?.stop();
  });

  it('shortens the headline end to end: open, say, search, read, edit, and the Cloud editor shows it all', async () => {
    const opened = await call('feega_open', {});
    expect(opened.error).toBe(false);
    expect(opened.text).toMatch(/ready/i);

    await call('feega_say', { text: 'Shortening the hero headline', kind: 'note' });
    const found = await call('feega_search', { query: 'codebase you already have' });
    expect(found.text).toContain(`${HERO}:4:`);
    await call('feega_read_file', { path: HERO });

    const edited = await call('feega_edit_file', { path: HERO, old_text: `, in the codebase you already have`, new_text: '', summary: 'Shorten the hero headline' });

    expect(edited.error).toBe(false);
    expect(edited.text).toMatch(/step \d+/);
    expect(read(HERO)).toContain(`>${SHORT}<`);
    await until(() => (stepsOf(ada).some((step) => step.kind === StepKind.Edit && step.status === StepStatus.Done) ? true : undefined));
    expect(messagesOf(ada)).toMatchObject([{ kind: MessageKind.Note, text: 'Shortening the hero headline' }]);
    expect(heard(ada).find((m) => m.kind === ToView.AgentPresence && m.agents.length > 0)).toMatchObject({ agents: [{ name: 'Claude' }] });
    expect(audit.map((entry) => [entry.tool, entry.result])).toEqual([
      ['feega_open', AuditResult.Ok],
      ['feega_say', AuditResult.Ok],
      ['feega_search', AuditResult.Ok],
      ['feega_read_file', AuditResult.Ok],
      ['feega_edit_file', AuditResult.Ok]
    ]);
  });

  it('undoes it through the journal when Claude asks, and tells the guest', async () => {
    const step = Number(/step (\d+)/.exec((await call('feega_edit_file', { path: HERO, old_text: SHORT, new_text: 'Edit visually', summary: 'Shorter still' })).text)![1]);

    const undone = await call('feega_undo', { step });

    expect(undone.error).toBe(false);
    expect(read(HERO)).toContain(`>${SHORT}<`);
    await until(() => (stepsOf(ada).some((candidate) => candidate.status === StepStatus.Undone) ? true : undefined));
  });

  it('refuses a whole-file write over what the host typed after Claude read the file', async () => {
    const seen = (await call('feega_read_file', { path: HERO })).text;
    writeFileSync(join(root, HERO), `${seen}// typed by the host\n`);

    const refused = await call('feega_edit_file', { path: HERO, content: seen.replace(SHORT, 'Nope'), summary: 'Race' });

    expect(refused.error).toBe(true);
    expect(refused.text).toMatch(/changed since you read it/);
    expect(read(HERO)).toContain('typed by the host');
    expect(read(HERO)).not.toContain('Nope');
  });

  it('keeps what the host typed when Claude edits a snippet of the file, since the edit is made on the current text', async () => {
    const edited = await call('feega_edit_file', { path: HERO, old_text: SHORT, new_text: 'Short', summary: 'Snippet' });

    expect(edited.error).toBe(false);
    expect(read(HERO)).toContain('typed by the host');
    expect(read(HERO)).toContain('>Short<');
  });

  it('lists the pages of the app with their params', async () => {
    const routes = await call('feega_routes', {});

    expect(routes.error).toBe(false);
    expect(routes.text.split('\n')).toEqual(expect.arrayContaining(['/', '/wiki/[lang]/[slug]']));
  });

  it('tells where the user is: the page and element their editor shows, and the routes', async () => {
    const view = `Feega selection\nsource: ${root}/${HERO}:4:2\nselector: section.hero\npage: /wiki/en/a\npreview: 390px`;
    const answering = (data: unknown) => {
      const message = JSON.parse(String(data)) as ViewMessage;
      if (message.kind === ToView.AgentAsk && message.ask === AgentAsk.Context) {
        send(panel, { kind: ToHost.AgentAnswer, id: message.id, png: null, text: view });
      }
    };
    panel.socket.on('message', answering);

    const context = await call('feega_context', {});
    panel.socket.off('message', answering);

    expect(context.error).toBe(false);
    expect(JSON.parse(context.text)).toMatchObject({ editors: [['Feega selection', `source: ${HERO}:4:2`, 'selector: section.hero', 'page: /wiki/en/a', 'preview: 390px']], routes: expect.arrayContaining(['/', '/wiki/[lang]/[slug]']) });
  });

  it('refuses a screenshot of a page with the reason from the host when the dev server is not running', async () => {
    const shot = await call('feega_screenshot', { route: '/wiki/en/a', viewport: 'mobile' });

    expect(shot.error).toBe(true);
    expect(shot.text).toMatch(/dev server is not running/i);
  });
});
