import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AgentEventKind, ConfigCategory, type AgentEvent, type AgentSession } from './agent-session';
import { openAcpAgent } from './acp-session';
import { Policy } from './permission-policy';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));
const WAIT_MS = 5000;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const SHOT_SERVER = { name: 'feega', command: '/usr/bin/node', args: ['/ext/mcp.cjs'], env: { FEEGA_PROJECT: '/work/app' } };

const open = async (policy = Policy.Ask, flags: string[] = [], resume: string | null = null, preferred: Record<string, string> = {}, mcp = [SHOT_SERVER]) => {
  const dir = mkdtempSync(join(tmpdir(), 'acp-'));
  const events: AgentEvent[] = [];
  const written: Record<string, string> = {};
  const session = await openAcpAgent(
    { command: process.execPath, args: [FAKE, ...flags] },
    {
      cwd: dir,
      resume,
      preferred,
      mcp,
      policy: () => policy,
      emit: (event) => events.push(event),
      files: {
        read: async (path) => readFileSync(path, 'utf8'),
        write: async (path, content) => void (written[path] = content)
      }
    }
  );
  return { dir, events, written, session };
};

const sessions: AgentSession[] = [];

afterEach(() => sessions.splice(0).forEach((s) => s.close()));

describe('the environment of the agent process', () => {
  it('keeps the host share credentials out and leaves the rest', async () => {
    const dump = join(mkdtempSync(join(tmpdir(), 'acp-env-')), 'env.json');
    process.env.FEEGA_SHARE_HOST_TOKEN = 'host-secret';
    process.env.DATABASE_URL = 'postgres://app';

    try {
      const { session } = await open(Policy.Ask, [`envfile=${dump}`]);
      sessions.push(session);
      await eventually(() => existsSync(dump));
      const seen = JSON.parse(readFileSync(dump, 'utf8'));

      expect(seen.DATABASE_URL).toBe('postgres://app');
      expect(seen).not.toHaveProperty('FEEGA_SHARE_HOST_TOKEN');
    } finally {
      delete process.env.FEEGA_SHARE_HOST_TOKEN;
      delete process.env.DATABASE_URL;
    }
  });
});

describe('the ACP session', () => {
  it('streams the reply text then reports the turn done', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('hello');

    const text = events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');
    expect(text).toBe('Hello');
    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
  });

  it('asks before a write and lands it through the editor when allowed', async () => {
    const { dir, events, written, session } = await open();
    sessions.push(session);
    const target = join(dir, 'a.txt');

    const turn = session.send(`write ${target}`);
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));
    const ask = events.find((e) => e.kind === AgentEventKind.Permission)!;
    expect(ask.kind === AgentEventKind.Permission && ask.tool.diffs[0].path).toBe(target);
    expect(written).toEqual({});

    if (ask.kind === AgentEventKind.Permission) {
      session.answer(ask.id, ask.options.find((o) => o.allows)!.id);
    }
    await turn;

    expect(written[target]).toBe('written by the agent\n');
  });

  it('writes nothing when the permission is rejected', async () => {
    const { dir, events, written, session } = await open();
    sessions.push(session);

    const turn = session.send(`write ${join(dir, 'a.txt')}`);
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));
    const ask = events.find((e) => e.kind === AgentEventKind.Permission)!;
    if (ask.kind === AgentEventKind.Permission) {
      session.answer(ask.id, ask.options.find((o) => !o.allows)!.id);
    }
    await turn;

    expect(written).toEqual({});
    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'denied')).toBe(true);
  });

  it('serves file reads from the editor', async () => {
    const { dir, events, session } = await open();
    sessions.push(session);
    const file = join(dir, 'in.txt');
    writeFileSync(file, 'from disk');

    await session.send(`read ${file}`);

    expect(events.some((e) => e.kind === AgentEventKind.Text && e.text === 'from disk')).toBe(true);
  });

  it('cancels a running turn', async () => {
    const { events, session } = await open();
    sessions.push(session);

    const turn = session.send('wait');
    await new Promise((resolve) => setTimeout(resolve, 100));
    await session.cancel();
    await turn;

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'cancelled' });
  });

  it('reports the plan', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('plan');

    expect(events.find((e) => e.kind === AgentEventKind.Plan)).toEqual({ kind: AgentEventKind.Plan, entries: [{ content: 'step one', status: 'in_progress' }] });
  });

  it('reports the modes the agent advertises', async () => {
    const { events, session } = await open();
    sessions.push(session);

    const modes = events.find((e) => e.kind === AgentEventKind.Modes);

    expect(modes).toMatchObject({ current: 'default', available: [{ id: 'default', name: 'Default' }, { id: 'acceptEdits' }, { id: 'plan', description: 'Plan without editing' }] });
  });

  it('switches the agent mode and reports it', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.setMode('plan');
    await eventually(() => events.filter((e) => e.kind === AgentEventKind.Modes).length > 1);

    expect(events.filter((e) => e.kind === AgentEventKind.Modes).at(-1)).toMatchObject({ current: 'plan' });
  });

  const configs = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Config ? [e.options] : []));

  it('reports the model and effort options the agent advertises and skips the others', async () => {
    const { events, session } = await open();
    sessions.push(session);

    expect(configs(events).at(0)).toEqual([
      { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet', description: 'Balanced' }, { id: 'haiku', name: 'Haiku', description: 'Fast' }] },
      { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'medium', values: [{ id: 'low', name: 'Low', description: '' }, { id: 'medium', name: 'Medium', description: '' }, { id: 'high', name: 'High', description: '' }] }
    ]);
  });

  it('changes an option and reports the new current value', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.setConfig('model', 'haiku');

    expect(configs(events).at(-1)?.find((o) => o.id === 'model')?.current).toBe('haiku');
  });

  it('follows an option the agent changes by itself', async () => {
    const { events, session } = await open();
    sessions.push(session);

    await session.send('retune');

    expect(configs(events).at(-1)?.find((o) => o.id === 'effort')?.current).toBe('high');
  });

  it('applies the preferred values the agent offers', async () => {
    const { events, session } = await open(Policy.Ask, [], null, { model: 'haiku', effort: 'high' });
    sessions.push(session);

    const last = configs(events).at(-1) ?? [];
    expect(last.map((o) => o.current)).toEqual(['haiku', 'high']);
  });

  it('ignores a preferred value the agent does not offer', async () => {
    const { events, session } = await open(Policy.Ask, [], null, { model: 'gone', effort: 'high' });
    sessions.push(session);

    const last = configs(events).at(-1) ?? [];
    expect(last.map((o) => o.current)).toEqual(['sonnet', 'high']);
  });

  describe('an agent that advertises session models instead of config options', () => {
    const MODELS_FLAG = ['models'];

    it('shows its models as the model picker', async () => {
      const { events, session } = await open(Policy.Ask, MODELS_FLAG);
      sessions.push(session);

      expect(configs(events).at(-1)).toEqual([
        { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'sonnet', values: [{ id: 'sonnet', name: 'Sonnet', description: 'Balanced' }, { id: 'haiku', name: 'Haiku', description: 'Fast' }] }
      ]);
    });

    it('switches the model and reports the new current value', async () => {
      const { events, session } = await open(Policy.Ask, MODELS_FLAG);
      sessions.push(session);

      await session.setConfig('model', 'haiku');

      expect(configs(events).at(-1)?.find((o) => o.id === 'model')?.current).toBe('haiku');
    });

    it('applies the preferred model the agent offers', async () => {
      const { events, session } = await open(Policy.Ask, MODELS_FLAG, null, { model: 'haiku' });
      sessions.push(session);

      expect(configs(events).at(-1)?.map((o) => o.current)).toEqual(['haiku']);
    });

    it('shows the models of a resumed session', async () => {
      const { events, session } = await open(Policy.Ask, ['load', ...MODELS_FLAG], 'fake-session');
      sessions.push(session);

      expect(configs(events).at(-1)?.map((o) => o.id)).toEqual(['model']);
    });
  });

  it('answers a write itself when the policy allows edits', async () => {
    const { dir, events, written, session } = await open(Policy.Edits);
    sessions.push(session);
    const target = join(dir, 'a.txt');

    await session.send(`write ${target}`);

    expect(events.some((e) => e.kind === AgentEventKind.Permission)).toBe(false);
    expect(written[target]).toBe('written by the agent\n');
  });

  it('still asks for a write when the policy is Ask every time', async () => {
    const { dir, events, session } = await open(Policy.Ask);
    sessions.push(session);

    void session.send(`write ${join(dir, 'a.txt')}`);
    await eventually(() => events.some((e) => e.kind === AgentEventKind.Permission));
  });

  it('signs in with the login method the agent offers when it asks for authentication', async () => {
    const { events, session } = await open(Policy.Ask, ['login']);
    sessions.push(session);

    await session.send('hello');

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
  });

  it('resumes the agent session without replaying its history into the transcript', async () => {
    const { events, session } = await open(Policy.Ask, ['load'], 'old-session');
    sessions.push(session);

    expect(session.resumed).toBe(true);
    expect(session.id).toBe('old-session');
    expect(events.some((e) => e.kind === AgentEventKind.Text)).toBe(false);
    expect(events.find((e) => e.kind === AgentEventKind.Modes)).toMatchObject({ current: 'plan' });
  });

  it('starts a new session when the agent cannot load one', async () => {
    const { session } = await open(Policy.Ask, [], 'old-session');
    sessions.push(session);

    expect(session.resumed).toBe(false);
    expect(session.id).toBe('fake-session');
  });

  const said = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Text ? [e.text] : [])).join('');

  describe('tools served by the editor', () => {
    it('hands the agent the MCP servers of the editor when the session starts', async () => {
      const { events, session } = await open();
      sessions.push(session);

      await session.send('mcp');

      expect(JSON.parse(said(events))).toEqual([{ name: 'feega', command: '/usr/bin/node', args: ['/ext/mcp.cjs'], env: [{ name: 'FEEGA_PROJECT', value: '/work/app' }] }]);
    });

    it('hands them over again when it resumes a session', async () => {
      const { events, session } = await open(Policy.Ask, ['load'], 'old-session');
      sessions.push(session);

      await session.send('mcp');

      expect(JSON.parse(said(events))).toHaveLength(1);
    });
  });

  describe('screenshots in the prompt', () => {
    it('reports that the agent takes images when it advertises it', async () => {
      const { session } = await open(Policy.Ask, ['images']);
      sessions.push(session);

      expect(session.images).toBe(true);
    });

    it('reports no images for an agent that does not advertise them', async () => {
      const { session } = await open();
      sessions.push(session);

      expect(session.images).toBe(false);
    });

    const promptLog = () => join(mkdtempSync(join(tmpdir(), 'acp-log-')), 'prompts.jsonl');
    const promptsIn = (log: string) => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []);

    it('sends the images as image blocks before the text', async () => {
      const log = promptLog();
      const { events, session } = await open(Policy.Ask, ['images', `log=${log}`]);
      sessions.push(session);

      await session.send('seen', [{ mimeType: 'image/png', data: 'iVBORw0K' }, { mimeType: 'image/jpeg', data: 'AAAA' }]);

      expect(promptsIn(log)).toEqual([[{ type: 'image', data: 'iVBORw0K', mimeType: 'image/png' }, { type: 'image', data: 'AAAA', mimeType: 'image/jpeg' }, { type: 'text', text: 'seen' }]]);
      expect(said(events)).toBe('Received 2 images (png, jpg)');
    });

    it('drops the images for an agent that cannot take them', async () => {
      const log = promptLog();
      const { events, session } = await open(Policy.Ask, [`log=${log}`]);
      sessions.push(session);

      await session.send('seen', [{ mimeType: 'image/png', data: 'iVBORw0K' }]);

      expect(promptsIn(log)).toEqual([[{ type: 'text', text: 'seen' }]]);
      expect(said(events)).toBe('Received 0 images ()');
    });
  });
});

const failures = (events: AgentEvent[]) => events.flatMap((e) => (e.kind === AgentEventKind.Failed ? [e.reason] : []));

describe('a misbehaving agent', () => {
  it('answers a CRLF framed agent like any other', async () => {
    const { events, session } = await open(Policy.Ask, ['crlf']);
    sessions.push(session);

    await session.send('hello');

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
  });

  it('never answers a banner line on stdout as if it were a bad message', async () => {
    const record = join(mkdtempSync(join(tmpdir(), 'acp-')), 'received.txt');
    const { events, session } = await open(Policy.Ask, ['noise', `received=${record}`]);
    sessions.push(session);

    await session.send('hello');

    expect(events.at(-1)).toEqual({ kind: AgentEventKind.Done, reason: 'end_turn' });
    expect(readFileSync(record, 'utf8')).not.toContain('-32700');
  });

  it('reports the first stderr line when the agent dies on start', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'acp-'));
    const events: AgentEvent[] = [];
    const deps = { cwd: dir, resume: null, preferred: {}, mcp: [], policy: () => Policy.Ask, emit: (e: AgentEvent) => events.push(e), files: { read: async () => '', write: async () => undefined } };

    await expect(openAcpAgent({ command: process.execPath, args: [FAKE, 'crash=Unknown arguments: acp'] }, deps)).rejects.toThrow('the agent exited (1): Unknown arguments: acp');
  });

  it('reports a death mid session once, with its first stderr line', async () => {
    const { events, session } = await open(Policy.Ask, ['die=Segmentation fault']);
    sessions.push(session);

    await session.send('hello');
    await session.send('hello');
    await eventually(() => failures(events).length > 0);

    expect(failures(events)).toEqual(['the agent exited (1): Segmentation fault']);
  });
});
