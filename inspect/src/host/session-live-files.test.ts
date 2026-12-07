import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AskKind, SayKind } from '../../../packages/share-protocol/src/ask';
import { MessageKind, StepKind, StepStatus, type AgentStep } from '../agent-steps';
import { AgentAsk, ToHost, ToView, type ChangeRow, type HostMessage, type ViewMessage } from '../messages';
import type { Platform } from './platform';
import { inspectSession } from './session';
import type { HostAnswers } from './share/host-answers';

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'feega-live-files-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'src/App.svelte'), '<h1>Hi</h1>\n');
  writeFileSync(join(dir, '.env'), 'SECRET=1\n');
  const sent: ViewMessage[] = [];
  let answers: HostAnswers | undefined;
  let handle: (message: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (message: ViewMessage) => void sent.push(message),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    share: {
      editorUrl: async () => null,
      control: (hooks: { answers?: HostAnswers }) => ((answers = hooks.answers), { plan: async () => ({ shareOrg: false }) })
    }
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, 50));
  const history = () => sent.flatMap((m) => (m.kind === ToView.History ? [m.changes] : [])).at(-1) as ChangeRow[];

  return { dir, session, sent, send: (message: HostMessage) => handle(message), ask: answers!, history, read: (path: string) => readFileSync(join(dir, path), 'utf8') };
}

describe('files of the open session, written by the MCP', () => {
  it('writes the file in the working tree and shows it in the changes list', async () => {
    const { session, ask, history, read } = await setup();

    const answer = await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: '<h1>Hello</h1>\n' });

    expect(answer).toEqual({ text: 'written, step 1', png: null });
    expect(read('src/App.svelte')).toBe('<h1>Hello</h1>\n');
    expect(history()).toMatchObject([{ at: 'src/App.svelte', prop: 'agent', files: ['src/App.svelte'] }]);
    await session.stop();
  });

  it('tells the editor a remote agent wrote, and lets the user undo it', async () => {
    const { session, ask, send, sent, read } = await setup();

    await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: '<h1>Hello</h1>\n' });

    expect(sent.filter((m) => m.kind === ToView.RemoteWrite)).toEqual([{ kind: ToView.RemoteWrite, path: 'src/App.svelte', agent: 'Claude (remote)' }]);
    await send({ kind: ToHost.Undo });
    expect(read('src/App.svelte')).toBe('<h1>Hi</h1>\n');
    await session.stop();
  });

  it('does not announce a refused write', async () => {
    const { session, ask, sent } = await setup();

    await ask(AskKind.WriteFile, { path: 'package.json', content: '{"scripts":{"postinstall":"x"}}' });

    expect(sent.filter((m) => m.kind === ToView.RemoteWrite)).toEqual([]);
    await session.stop();
  });

  it('reads the working copy, including what was just written', async () => {
    const { session, ask } = await setup();

    await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: 'changed\n' });

    expect(await ask(AskKind.ReadFile, { path: 'src/App.svelte' })).toEqual({ text: 'changed\n', png: null });
    await session.stop();
  });

  it('says a file does not exist rather than inventing it', async () => {
    const { session, ask } = await setup();

    expect(await ask(AskKind.ReadFile, { path: 'src/Missing.svelte' })).toMatchObject({ text: null, error: expect.stringContaining('does not exist') });
    await session.stop();
  });

  it('refuses secrets and paths outside the project, and writes nothing', async () => {
    const { session, ask, read } = await setup();

    expect(await ask(AskKind.ReadFile, { path: '.env' })).toMatchObject({ text: null, error: expect.any(String) });
    expect(await ask(AskKind.WriteFile, { path: '.env', content: 'x' })).toMatchObject({ error: expect.any(String) });
    expect(await ask(AskKind.WriteFile, { path: '../escape.txt', content: 'x' })).toMatchObject({ error: expect.any(String) });
    expect(read('.env')).toBe('SECRET=1\n');
    await session.stop();
  });

  it('answers the browser editor, which cannot reach the relay itself', async () => {
    const { session, send, sent, read } = await setup();

    await send({ kind: ToHost.AgentFile, id: 5, ask: AgentAsk.Write, file: { path: 'src/App.svelte', content: 'from the phone\n' } });
    await send({ kind: ToHost.AgentFile, id: 6, ask: AgentAsk.Read, file: { path: 'src/App.svelte' } });
    await send({ kind: ToHost.AgentFile, id: 7, ask: AgentAsk.Read, file: { path: '.env' } });

    const replies = sent.filter((m) => m.kind === ToView.AgentFile);
    expect(read('src/App.svelte')).toBe('from the phone\n');
    expect(replies).toMatchObject([
      { id: 5, text: 'written, step 1', error: null },
      { id: 6, text: 'from the phone\n', error: null },
      { id: 7, text: null, error: expect.any(String) }
    ]);
    await session.stop();
  });
});

const stepsOf = (sent: ViewMessage[]) => sent.flatMap((m) => (m.kind === ToView.AgentStep && 'step' in m.entry ? [m.entry.step] : []));
const messagesOf = (sent: ViewMessage[]) => sent.flatMap((m) => (m.kind === ToView.AgentStep && 'message' in m.entry ? [m.entry.message] : []));
const lastStep = (sent: ViewMessage[], id: string): AgentStep => stepsOf(sent).filter((step) => step.id === id).at(-1)!;

describe('what the remote agent does, as the editor sees it', () => {
  it('shows each file the agent reads and edits as a step, and the edit can be undone by the agent through the journal', async () => {
    const { session, ask, sent, read, history } = await setup();

    await ask(AskKind.ReadFile, { path: 'src/App.svelte' });
    const written = await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: '<h1>Short</h1>\n', summary: 'Shorten the headline' });
    const undone = await ask(AskKind.Undo, { path: '', id: Number(/step (\d+)/.exec(written.text!)![1]) });

    expect(lastStep(sent, 'a1')).toMatchObject({ kind: StepKind.Read, label: 'src/App.svelte', status: StepStatus.Done });
    expect(lastStep(sent, 'a2')).toMatchObject({ kind: StepKind.Edit, label: 'Shorten the headline', status: StepStatus.Undone });
    expect(undone.text).toBe('undone');
    expect(read('src/App.svelte')).toBe('<h1>Hi</h1>\n');
    expect(history()).toEqual([]);
    await session.stop();
  });

  it('undoes through the journal when the user presses Undo on the step', async () => {
    const { session, ask, send, sent, read } = await setup();
    await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: '<h1>Short</h1>\n' });

    await send({ kind: ToHost.AgentUndo, id: 'a1' });

    expect(read('src/App.svelte')).toBe('<h1>Hi</h1>\n');
    expect(lastStep(sent, 'a1').status).toBe(StepStatus.Undone);
    await session.stop();
  });

  it('marks the step changed and keeps the user text when the file moved on', async () => {
    const { session, ask, send, sent, read, dir } = await setup();
    await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: '<h1>Short</h1>\n' });
    writeFileSync(join(dir, 'src/App.svelte'), '<h1>The user typed this</h1>\n');

    await send({ kind: ToHost.AgentUndo, id: 'a1' });

    expect(read('src/App.svelte')).toBe('<h1>The user typed this</h1>\n');
    expect(lastStep(sent, 'a1').status).toBe(StepStatus.Changed);
    await session.stop();
  });

  it('refuses to overwrite what the user typed after the agent read the file', async () => {
    const { session, ask, read, dir } = await setup();
    await ask(AskKind.ReadFile, { path: 'src/App.svelte' });
    writeFileSync(join(dir, 'src/App.svelte'), '<h1>The user typed this</h1>\n');

    const answer = await ask(AskKind.WriteFile, { path: 'src/App.svelte', content: '<h1>Agent</h1>\n' });

    expect(answer.error).toMatch(/changed since you read it/);
    expect(read('src/App.svelte')).toBe('<h1>The user typed this</h1>\n');
    await session.stop();
  });

  it('lists and searches the files, never the secrets', async () => {
    const { session, ask } = await setup();

    const files = await ask(AskKind.ListFiles, { path: '' });
    const found = await ask(AskKind.SearchFiles, { path: '', query: 'hi' });

    expect(files.text!.split('\n').sort()).toEqual(['package.json', 'src/App.svelte']);
    expect(found.text).toBe('src/App.svelte:1: <h1>Hi</h1>');
    await session.stop();
  });

  it('shows what the agent says, in order with the steps', async () => {
    const { session, ask, sent } = await setup();

    await ask(AskKind.Say, { path: '', text: 'Shortening the **headline**', say: SayKind.Note });

    expect(messagesOf(sent)).toMatchObject([{ kind: MessageKind.Note, text: 'Shortening the **headline**' }]);
    await session.stop();
  });

  it('answers every question with a refusal while the user has the agent paused', async () => {
    const { session, ask, send, sent } = await setup();

    await send({ kind: ToHost.AgentPause, on: true });
    const answer = await ask(AskKind.ReadFile, { path: 'src/App.svelte' });
    await send({ kind: ToHost.AgentPause, on: false });

    expect(answer.error).toMatch(/paused/i);
    expect(sent.filter((m) => m.kind === ToView.AgentPause)).toEqual([
      { kind: ToView.AgentPause, paused: true },
      { kind: ToView.AgentPause, paused: false }
    ]);
    expect((await ask(AskKind.ReadFile, { path: 'src/App.svelte' })).error).toBeUndefined();
    await session.stop();
  });

  it('reports the status of the project', async () => {
    const { session, ask } = await setup();

    expect(JSON.parse((await ask(AskKind.Status)).text!)).toMatchObject({ devServer: expect.stringMatching(/up|down/), paused: false });
    await session.stop();
  });
});
