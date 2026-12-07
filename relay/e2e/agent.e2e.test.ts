import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { AskKind, Level, SayKind, type Answered } from '../../packages/share-protocol/src/ask';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { newSid } from '../../packages/share-protocol/src/sid';
import { MessageKind, StepKind, StepStatus, type AgentMessage, type AgentStep } from '../../inspect/src/agent-steps';
import { editorServer, type EditorServer } from '../../inspect/src/host/editor-server';
import { memoryAccountStore } from '../../inspect/src/host/account';
import { memoryOnboardingStore } from '../../inspect/src/host/onboarding';
import type { Platform } from '../../inspect/src/host/platform';
import { inspectSession } from '../../inspect/src/host/session';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { SOCKET_PATH, ShareState, ToHost, ToView, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { BOOT_MS, HOUR_S, LOOPBACK, SECRET, WAIT_MS, bootRelay, cookieOf, nowS, openVisitor, token, until, type Relay, type Visitor } from './rig';

const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const HERO = 'src/components/Hero.tsx';
const ORIGINAL = "import './Hero.css';\n\nexport function Hero() {\n  return <section className=\"hero\">Edit your app visually, in the codebase you already have</section>;\n}\n";
const SHORTER = ORIGINAL.replace(', in the codebase you already have', '');

const send = (visitor: Visitor, message: HostMessage) => visitor.socket.send(JSON.stringify(message));
const heard = (visitor: Visitor): ViewMessage[] => visitor.inbox.map((text) => JSON.parse(text) as ViewMessage);
const stepsOf = (visitor: Visitor): AgentStep[] => heard(visitor).flatMap((m) => (m.kind === ToView.AgentStep && 'step' in m.entry ? [m.entry.step] : []));
const messagesOf = (visitor: Visitor): AgentMessage[] => heard(visitor).flatMap((m) => (m.kind === ToView.AgentStep && 'message' in m.entry ? [m.entry.message] : []));
const stepNow = (visitor: Visitor, id: string) => stepsOf(visitor).filter((step) => step.id === id).at(-1);

describe('Claude driving a host through the real relay and the real session', () => {
  let relay: Relay;
  let editor: EditorServer;
  let root: string;
  let panel: Visitor;
  let ada: Visitor;
  const sid = newSid();
  const read = (file: string) => readFileSync(join(root, file), 'utf8');

  const ask = async (kind: AskKind, body?: unknown, level = Level.Write): Promise<{ status: number; answer: Answered }> => {
    const agent = await signToken({ sid, role: 'agent', sub: 'user-9', org: 'org-1', exp: nowS() + 60, name: 'Claude', ask: kind, aud: Audience.Agent, lvl: level }, SECRET);
    const response = await fetch(`http://${LOOPBACK}:${relay.port}/ask?kind=${kind}`, { method: 'POST', headers: { authorization: `Bearer ${agent}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    const payload = response.headers.get('content-type')?.includes('json') ? await response.json() : { text: null, png: null, error: await response.text() };

    return { status: response.status, answer: payload as Answered };
  };

  beforeAll(async () => {
    relay = await bootRelay();
    root = mkdtempSync(join(tmpdir(), 'feega-agent-e2e-'));
    cpSync(FIXTURE, root, { recursive: true });
    writeFileSync(join(root, HERO), ORIGINAL);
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
  }, BOOT_MS + WAIT_MS * 3);

  afterAll(async () => {
    [panel, ada].forEach((visitor) => visitor?.socket.terminate());
    await editor?.close();
    relay?.stop();
  });

  it('answers the status of the project, and the editor of the visitor sees Claude connected', async () => {
    const { status, answer } = await ask(AskKind.Status);

    expect(status).toBe(200);
    expect(JSON.parse(answer.text!)).toMatchObject({ devServer: 'down', paused: false });
    const present = await until(() => heard(ada).find((m) => m.kind === ToView.AgentPresence && m.agents.length > 0));
    expect(present).toMatchObject({ agents: [{ userId: 'user-9', name: 'Claude' }] });
  });

  it('finds the headline by searching, reads the file and shortens it through the journal, and the guest sees every step', async () => {
    await ask(AskKind.Say, { text: 'Shortening the hero headline', say: SayKind.Note });
    const found = await ask(AskKind.SearchFiles, { query: 'codebase you already have' });
    expect(found.answer.text).toContain(`${HERO}:4:`);
    await ask(AskKind.ReadFile, { path: HERO });

    const wrote = await ask(AskKind.WriteFile, { path: HERO, content: SHORTER, summary: 'Shorten the hero headline' });

    expect(wrote.answer.text).toMatch(/^written, step \d+$/);
    expect(read(HERO)).toBe(SHORTER);
    await until(() => (stepNow(ada, 'a4')?.status === StepStatus.Done ? true : undefined));
    expect(stepsOf(ada).filter((step) => step.status === StepStatus.Done).map((step) => [step.kind, step.label])).toEqual([
      [StepKind.Read, '"codebase you already have"'],
      [StepKind.Read, HERO],
      [StepKind.Edit, 'Shorten the hero headline']
    ]);
    expect(messagesOf(ada)).toMatchObject([{ kind: MessageKind.Note, text: 'Shortening the hero headline' }]);
  });

  it('lets the guest undo the agent edit from the panel, and the file goes back', async () => {
    send(ada, { kind: ToHost.AgentUndo, id: 'a4' });

    await until(() => (stepNow(ada, 'a4')?.status === StepStatus.Undone ? true : undefined));
    expect(read(HERO)).toBe(ORIGINAL);
  });

  it('refuses to undo over what the host typed, and keeps the typing', async () => {
    const wrote = await ask(AskKind.WriteFile, { path: HERO, content: SHORTER, summary: 'Shorten it again' });
    const change = Number(/step (\d+)/.exec(wrote.answer.text!)![1]);
    writeFileSync(join(root, HERO), `${SHORTER}// typed by the host\n`);

    const undone = await ask(AskKind.Undo, { id: change });

    expect(undone.answer.error).toBeTruthy();
    expect(read(HERO)).toContain('typed by the host');
  });

  it('refuses a message and an undo to a connection that may only read, and still lists files', async () => {
    expect((await ask(AskKind.Say, { text: 'x', say: SayKind.Note }, Level.Read)).status).toBe(403);
    expect((await ask(AskKind.Undo, { id: 1 }, Level.Read)).status).toBe(403);
    const listed = await ask(AskKind.ListFiles, { path: 'src/components' }, Level.Read);
    expect(listed.answer.text).toContain('src/components/Hero.tsx');
  });

  it('answers every question with a refusal while the guest has paused the agent', async () => {
    send(ada, { kind: ToHost.AgentPause, on: true });
    await until(() => heard(panel).find((m) => m.kind === ToView.AgentPause && m.paused));

    const refused = await ask(AskKind.ReadFile, { path: HERO });
    send(ada, { kind: ToHost.AgentPause, on: false });
    await until(() => heard(panel).find((m) => m.kind === ToView.AgentPause && !m.paused));

    expect(refused.answer.error).toMatch(/paused/i);
    expect((await ask(AskKind.ReadFile, { path: HERO })).answer.error).toBeUndefined();
  });
});
