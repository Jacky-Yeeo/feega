import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AskKind, Level, SayKind, Viewport } from '../../../../packages/share-protocol/src/ask';
import { buildServer } from './tools';
import { AuditResult, Phase, ProjectSandbox, Surface, type AuditEntry, type Caller, type Landed, type LivePort, type Place, type ProjectInfo, type ProjectListing, type SandboxView } from './ports';

const MINE = 'org-mine';
const THEIRS = 'org-theirs';

const project = (over: Partial<ProjectInfo>): ProjectInfo => ({ id: 'p1', orgId: MINE, name: 'traidue', repo: 'acme/traidue', branch: 'main', lastEditedAt: '2026-12-03T10:00:00.000Z', lastEditedBy: 'Andrea', ...over });

const listing = (over: Partial<ProjectListing>): ProjectListing => ({ ...project({}), sandbox: ProjectSandbox.NeverOpened, attached: false, viewers: 0, ...over });

const TRAIDUE = project({});
const TRAIDUE_LISTING = listing({});
const SECRET = project({ id: 'p9', orgId: THEIRS, name: 'Secret' });
const PLACE: Place = { surface: Surface.Relay, seenAt: '2026-12-06T10:00:00.000Z', session: 'abcdefghij' };
const landed = (over: Partial<Landed> = {}): Landed => ({ text: null, png: null, place: PLACE, ...over });

let live: { ask: ReturnType<typeof vi.fn>; places: ReturnType<typeof vi.fn> };
let sandbox: { status: ReturnType<typeof vi.fn>; open: ReturnType<typeof vi.fn>; chooseApp: ReturnType<typeof vi.fn> };
let audit: AuditEntry[];
let auditFails: boolean;
let clockMs: number;
let listed: ProjectListing[];

const connect = async (caller: Partial<Caller> = {}) => {
  const ports = {
    projects: { list: vi.fn(async (orgIds: string[]) => listed.filter((p) => orgIds.includes(p.orgId))), find: vi.fn(async (orgIds: string[], ref: string) => [TRAIDUE, SECRET].find((p) => orgIds.includes(p.orgId) && p.name.toLowerCase() === ref.toLowerCase()) ?? null), presence: vi.fn(async () => []) },
    repo: { read: vi.fn(), edit: vi.fn() },
    live: live as unknown as LivePort,
    cloud: { link: vi.fn(), liveLink: () => '' },
    sandbox,
    clock: { now: () => clockMs, sleep: async (ms: number) => void (clockMs += ms) },
    audit: { record: async (entry: AuditEntry) => (auditFails ? Promise.reject(new Error('db down')) : void audit.push(entry)) }
  };
  const server = buildServer(ports as never, { userId: 'u1', orgIds: [MINE], editOrgIds: [MINE], client: 'Claude', ...caller });
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(far), client.connect(near)]);

  return client;
};

const call = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string; data?: string; mimeType?: string }[] };

  return { error: Boolean(result.isError), text: result.content.map((part) => part.text ?? '').join(''), content: result.content };
};

const awake = (): SandboxView => ({ phase: Phase.Awake, failure: null });

beforeEach(() => {
  live = { ask: vi.fn(async () => landed({ text: 'ok' })), places: vi.fn(async () => [PLACE]) };
  sandbox = { status: vi.fn(async () => awake()), open: vi.fn(async () => ({ ok: true, paused: null })), chooseApp: vi.fn(async () => ({ ok: true, paused: null })) };
  audit = [];
  auditFails = false;
  clockMs = 0;
  listed = [TRAIDUE_LISTING, listing({ id: 'p9', orgId: THEIRS, name: 'Secret' })];
});

const askedWith = (kind: AskKind) => live.ask.mock.calls.filter((args) => args[2] === kind).map((args) => args[3]);

describe('the agent tool list', () => {
  const NAMES = ['feega_projects', 'feega_open', 'feega_list_files', 'feega_search', 'feega_read_file', 'feega_edit_file', 'feega_screenshot', 'feega_undo', 'feega_say', 'feega_context', 'feega_routes'];

  it('has the eleven tools of the remote agent', async () => {
    const { tools } = await (await connect()).listTools();

    expect(tools.map((tool) => tool.name).filter((name) => name.startsWith('feega_')).sort()).toEqual([...NAMES].sort());
  });

  it('tells Claude to open the project first, in every tool that needs it', async () => {
    const { tools } = await (await connect()).listTools();

    for (const name of ['feega_list_files', 'feega_search', 'feega_read_file', 'feega_edit_file', 'feega_screenshot', 'feega_undo', 'feega_say', 'feega_context', 'feega_routes']) {
      expect(tools.find((tool) => tool.name === name)?.description, name).toMatch(/feega_open/);
    }
    expect(tools.find((tool) => tool.name === 'feega_open')?.description).toMatch(/first/i);
  });

  it('tells Claude to read the context right after opening, and to give a route to see a page', async () => {
    const { tools } = await (await connect()).listTools();
    const description = (name: string) => tools.find((tool) => tool.name === name)?.description ?? '';

    expect(description('feega_context')).toMatch(/right after feega_open/i);
    expect(description('feega_screenshot')).toMatch(/route/i);
    expect(description('feega_routes')).toMatch(/slug/i);
  });

  it('tells Claude when to speak to the user', async () => {
    const { tools } = await (await connect()).listTools();
    const description = tools.find((tool) => tool.name === 'feega_say')?.description ?? '';

    expect(description).toMatch(/start/i);
    expect(description).toMatch(/question/i);
    expect(description).toMatch(/end/i);
  });

  it('marks what only reads, and what changes the project', async () => {
    const { tools } = await (await connect()).listTools();
    const hints = (name: string) => tools.find((tool) => tool.name === name)?.annotations;

    for (const name of ['feega_projects', 'feega_list_files', 'feega_search', 'feega_read_file', 'feega_screenshot', 'feega_context', 'feega_routes']) {
      expect(hints(name)?.readOnlyHint, name).toBe(true);
    }
    expect(hints('feega_edit_file')?.readOnlyHint).toBe(false);
    expect(hints('feega_edit_file')?.title).toBeTruthy();
  });
});

describe('feega_projects', () => {
  it('lists only the projects of the teams of the user', async () => {
    const { text } = await call(await connect(), 'feega_projects');

    expect(JSON.parse(text).map((p: { name: string }) => p.name)).toEqual(['traidue']);
  });

  it('says per project the sandbox state, the attached editor and the viewers', async () => {
    const running = listing({ id: 'p2', name: 'fixture', sandbox: ProjectSandbox.Running, attached: true, viewers: 2 });
    listed = [TRAIDUE_LISTING, running];

    const { text } = await call(await connect(), 'feega_projects');

    expect(JSON.parse(text)).toEqual([
      expect.objectContaining({ name: 'fixture', sandbox: 'running', attached: true, viewers: 2, lastEditedAt: TRAIDUE_LISTING.lastEditedAt }),
      expect.objectContaining({ name: 'traidue', sandbox: 'never opened', attached: false, viewers: 0 })
    ]);
  });

  it('puts the active projects first', async () => {
    const all = [
      listing({ id: 'a', name: 'idle', sandbox: ProjectSandbox.Paused, lastEditedAt: '2026-12-05T10:00:00.000Z' }),
      listing({ id: 'b', name: 'starting', sandbox: ProjectSandbox.Starting }),
      listing({ id: 'c', name: 'watched', sandbox: ProjectSandbox.Paused, attached: true }),
      listing({ id: 'd', name: 'running', sandbox: ProjectSandbox.Running })
    ];

    listed = all;

    const { text } = await call(await connect(), 'feega_projects');

    expect(JSON.parse(text).map((p: { name: string }) => p.name)).toEqual(['running', 'starting', 'watched', 'idle']);
  });

  it('answers without waking or asking anything', async () => {
    await call(await connect(), 'feega_projects');

    expect(live.ask).not.toHaveBeenCalled();
    expect(live.places).not.toHaveBeenCalled();
    expect(sandbox.open).not.toHaveBeenCalled();
    expect(sandbox.status).not.toHaveBeenCalled();
  });

  it('tells Claude to call it first and that it wakes nothing', async () => {
    const tools = (await (await connect()).listTools()).tools;
    const description = (name: string) => tools.find((tool) => tool.name === name)?.description ?? '';

    expect(description('feega_projects')).toContain('Call this first when the user asks what is open, connected or available. It answers without waking anything.');
    expect(description('feega_screenshot')).toContain('Only for a project you already opened with `feega_open`. Never use it to discover which projects are open.');
    expect(description('feega_context')).toMatch(/which page is open/i);
  });
});

describe('feega_open', () => {
  it('opens the app the caller names', async () => {
    sandbox.status.mockResolvedValueOnce({ phase: Phase.Asleep, failure: null }).mockResolvedValue(awake());

    await call(await connect(), 'feega_open', { project: 'traidue', app: 'apps/web' });

    expect(sandbox.open).toHaveBeenCalledWith(expect.objectContaining({ name: 'traidue' }), expect.anything(), 'apps/web');
  });

  it('says the app is not running, with the reason, when the host is up without an app', async () => {
    sandbox.status.mockResolvedValue({ phase: Phase.Awake, failure: null, appDown: 'feega: this repository holds 9 apps: choose one' });

    const { text } = await call(await connect(), 'feega_open', { project: 'traidue' });

    expect(text).toContain('The app is NOT running');
    expect(text).toContain('holds 9 apps');
  });

  it('lists the apps to choose from and says how to pick one, instead of leaving the agent stuck', async () => {
    sandbox.status.mockResolvedValue({ phase: Phase.Awake, failure: null, appDown: 'feega: this repository holds 2 apps: choose one', apps: [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }] });

    const { text } = await call(await connect(), 'feega_open', { project: 'traidue' });

    expect(text).toContain('apps/web (next)');
    expect(text).toContain('apps/docs (astro)');
    expect(text).toContain('feega_open again with app');
  });

  it('wakes the project and says it is ready', async () => {
    sandbox.status.mockResolvedValueOnce({ phase: Phase.Asleep, failure: null }).mockResolvedValue(awake());

    const { text, error } = await call(await connect(), 'feega_open', { project: 'traidue' });

    expect(error).toBe(false);
    expect(sandbox.open).toHaveBeenCalledTimes(1);
    expect(text).toMatch(/ready/i);
    expect(text).toMatch(/feega_say/);
  });

  it('says to call it again when the project is still waking after the cap', async () => {
    sandbox.status.mockResolvedValue({ phase: Phase.Waking, failure: null });

    const { text, error } = await call(await connect(), 'feega_open', { project: 'traidue' });

    expect(error).toBe(false);
    expect(text).toMatch(/still waking/i);
    expect(text).toMatch(/feega_open again/);
  });

  it('tells which project it paused to make room', async () => {
    sandbox.status.mockResolvedValueOnce({ phase: Phase.Asleep, failure: null }).mockResolvedValue(awake());
    sandbox.open.mockResolvedValue({ ok: true, paused: 'Northwind' });

    expect((await call(await connect(), 'feega_open', { project: 'traidue' })).text).toMatch(/paused Northwind/);
  });

  it('is refused for someone who cannot edit the project', async () => {
    const { error, text } = await call(await connect({ editOrgIds: [] }), 'feega_open', { project: 'traidue' });

    expect(error).toBe(true);
    expect(text).toMatch(/permission to edit/);
    expect(sandbox.open).not.toHaveBeenCalled();
  });
});

describe('reading', () => {
  it('lists the files of a folder', async () => {
    live.ask.mockResolvedValue(landed({ text: 'src/a.ts\nsrc/b.ts' }));

    const { text } = await call(await connect(), 'feega_list_files', { project: 'traidue', path: 'src' });

    expect(text).toBe('src/a.ts\nsrc/b.ts');
    expect(askedWith(AskKind.ListFiles)).toEqual([{ path: 'src' }]);
  });

  it('lists the root when no folder is given', async () => {
    await call(await connect(), 'feega_list_files', { project: 'traidue' });

    expect(askedWith(AskKind.ListFiles)).toEqual([{ path: '' }]);
  });

  it('searches for a text', async () => {
    live.ask.mockResolvedValue(landed({ text: 'src/Hero.svelte:4: <h1>Edit your app visually</h1>' }));

    const { text } = await call(await connect(), 'feega_search', { project: 'traidue', query: 'visually' });

    expect(text).toContain('src/Hero.svelte:4');
    expect(askedWith(AskKind.SearchFiles)).toEqual([{ path: '', query: 'visually' }]);
  });

  it('reads a file, and never asks the host for a secret', async () => {
    live.ask.mockResolvedValue(landed({ text: '<h1>Hi</h1>' }));
    const client = await connect();

    expect((await call(client, 'feega_read_file', { project: 'traidue', path: 'src/Hero.svelte' })).text).toBe('<h1>Hi</h1>');
    expect((await call(client, 'feega_read_file', { project: 'traidue', path: '.env' })).error).toBe(true);
    expect(askedWith(AskKind.ReadFile)).toEqual([{ path: 'src/Hero.svelte' }]);
  });

  it('takes a screenshot as an image', async () => {
    live.ask.mockResolvedValue(landed({ png: 'iVBORw0K' }));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(content[0]).toMatchObject({ type: 'image', data: 'iVBORw0K', mimeType: 'image/png' });
  });

  it('renders the route asked for, in the viewport asked for, without any editor', async () => {
    live.ask.mockResolvedValue(landed({ png: 'iVBORw0K' }));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue', route: '/wiki/en/a/b', viewport: 'mobile' });

    expect(content[0]).toMatchObject({ type: 'image', data: 'iVBORw0K', mimeType: 'image/png' });
    expect(askedWith(AskKind.Render)).toEqual([{ path: '', route: '/wiki/en/a/b', viewport: Viewport.Mobile }]);
    expect(askedWith(AskKind.Screenshot)).toEqual([]);
  });

  it('renders the home page on desktop when no editor is open and no route is given', async () => {
    live.ask.mockResolvedValue(landed({ png: 'iVBORw0K' }));

    await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(askedWith(AskKind.Render)).toEqual([{ path: '', route: '/', viewport: Viewport.Desktop }]);
    expect(askedWith(AskKind.Screenshot)).toEqual([]);
  });

  it('captures the preview of an open browser editor when no route is given', async () => {
    live.places.mockResolvedValue([PLACE, { surface: Surface.Cloud, seenAt: PLACE.seenAt, session: null }]);
    live.ask.mockResolvedValue(landed({ png: 'EDITOR' }));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(content[0]).toMatchObject({ data: 'EDITOR' });
    expect(askedWith(AskKind.Render)).toEqual([]);
  });

  it('renders headless when the open editor has no preview to capture', async () => {
    live.places.mockResolvedValue([PLACE, { surface: Surface.Cloud, seenAt: PLACE.seenAt, session: null }]);
    live.ask.mockImplementation(async (_project: unknown, _caller: unknown, kind: AskKind) => (kind === AskKind.Screenshot ? landed() : landed({ png: 'HEADLESS' })));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(content[0]).toMatchObject({ data: 'HEADLESS' });
  });

  it('says the shot is a headless render when no editor answered', async () => {
    live.ask.mockResolvedValue(landed({ png: 'HEADLESS' }));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(content[1]).toMatchObject({ type: 'text' });
    expect(content[1].text).toMatch(/not the user's view/i);
    expect(content[1].text).toMatch(/light/i);
  });

  it('says nothing extra when the shot is the editor view', async () => {
    live.places.mockResolvedValue([PLACE, { surface: Surface.Cloud, seenAt: PLACE.seenAt, session: null }]);
    live.ask.mockResolvedValue(landed({ png: 'EDITOR' }));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(content).toHaveLength(1);
  });

  it('does not call a route shot a fallback', async () => {
    live.ask.mockResolvedValue(landed({ png: 'HEADLESS' }));

    const { content } = await call(await connect(), 'feega_screenshot', { project: 'traidue', route: '/about' });

    expect(content).toHaveLength(1);
  });

  it('skips the open editor when a route is given', async () => {
    live.places.mockResolvedValue([PLACE, { surface: Surface.Cloud, seenAt: PLACE.seenAt, session: null }]);
    live.ask.mockResolvedValue(landed({ png: 'HEADLESS' }));

    await call(await connect(), 'feega_screenshot', { project: 'traidue', route: '/about' });

    expect(askedWith(AskKind.Screenshot)).toEqual([]);
  });

  it('carries the reason a render failed', async () => {
    live.ask.mockResolvedValue(landed({ error: 'The app did not answer at /about.' }));

    const { error, text } = await call(await connect(), 'feega_screenshot', { project: 'traidue', route: '/about' });

    expect(error).toBe(true);
    expect(text).toMatch(/did not answer at \/about/);
  });

  it('names the project that is not open, so a wrong name is seen', async () => {
    live.ask.mockResolvedValue(null);

    const { text } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(text).toMatch(/traidue is not open/);
    expect(text).toMatch(/feega_open/);
  });

  it('answers at once when the project is not running, without asking the relay', async () => {
    sandbox.status.mockResolvedValue({ phase: Phase.Asleep, failure: null });

    const { error, text } = await call(await connect(), 'feega_screenshot', { project: 'traidue' });

    expect(error).toBe(true);
    expect(text).toBe('traidue is not running; call `feega_open` first');
    expect(live.ask).not.toHaveBeenCalled();
    expect(live.places).not.toHaveBeenCalled();
  });

  it('sends Claude to feega_open when no session is up', async () => {
    live.ask.mockResolvedValue(null);

    const { error, text } = await call(await connect(), 'feega_read_file', { project: 'traidue', path: 'a.ts' });

    expect(error).toBe(true);
    expect(text).toMatch(/feega_open/);
  });

  it('carries the reason the host gave', async () => {
    live.ask.mockResolvedValue(landed({ error: 'src/x.ts does not exist in the open session.' }));

    const { error, text } = await call(await connect(), 'feega_read_file', { project: 'traidue', path: 'src/x.ts' });

    expect(error).toBe(true);
    expect(text).toMatch(/does not exist/);
  });

  it('cannot reach a project of another team', async () => {
    const { error, text } = await call(await connect(), 'feega_read_file', { project: 'Secret', path: 'a.ts' });

    expect(error).toBe(true);
    expect(text).toMatch(/not found/);
    expect(live.ask).not.toHaveBeenCalled();
  });
});

describe('feega_context', () => {
  it('asks the host where the user is and returns its answer', async () => {
    live.ask.mockResolvedValue(landed({ text: '{"editors":[{"route":"/wiki"}]}' }));

    const { text } = await call(await connect(), 'feega_context', { project: 'traidue' });

    expect(text).toBe('{"editors":[{"route":"/wiki"}]}');
    expect(askedWith(AskKind.Context)).toEqual([undefined]);
  });

  it('lets a read-only grant ask', async () => {
    const { error } = await call(await connect({ grant: Level.Read }), 'feega_context', { project: 'traidue' });

    expect(error).toBe(false);
  });
});

describe('feega_routes', () => {
  it('asks the host for the routes with their slugs', async () => {
    live.ask.mockResolvedValue(landed({ text: '/wiki/[lang]/[section]/[slug]' }));

    const { text } = await call(await connect(), 'feega_routes', { project: 'traidue' });

    expect(text).toBe('/wiki/[lang]/[section]/[slug]');
    expect(askedWith(AskKind.Routes)).toEqual([undefined]);
  });
});

describe('feega_edit_file', () => {
  const HERO = '<h1>Edit your app visually, in the codebase you already have</h1>\n';

  beforeEach(() => {
    live.ask.mockImplementation(async (_project, _caller, kind: AskKind) => landed({ text: kind === AskKind.ReadFile ? HERO : 'written, step 3' }));
  });

  it('replaces one snippet through the host, with the summary, and returns the step to undo', async () => {
    const { text, error } = await call(await connect(), 'feega_edit_file', { project: 'traidue', path: 'src/Hero.svelte', old_text: 'Edit your app visually, in the codebase you already have', new_text: 'Edit your app visually', summary: 'Shorten the hero headline' });

    expect(error).toBe(false);
    expect(askedWith(AskKind.WriteFile)).toEqual([{ path: 'src/Hero.svelte', content: '<h1>Edit your app visually</h1>\n', summary: 'Shorten the hero headline' }]);
    expect(text).toMatch(/step 3/);
    expect(text).toMatch(/feega_undo/);
  });

  it('writes a whole file without reading it first', async () => {
    await call(await connect(), 'feega_edit_file', { project: 'traidue', path: 'src/New.svelte', content: '<p>x</p>', summary: 'Add a page' });

    expect(askedWith(AskKind.ReadFile)).toEqual([]);
    expect(askedWith(AskKind.WriteFile)).toEqual([{ path: 'src/New.svelte', content: '<p>x</p>', summary: 'Add a page' }]);
  });

  it('does not write when the snippet is not in the file, or appears twice', async () => {
    const client = await connect();

    expect((await call(client, 'feega_edit_file', { project: 'traidue', path: 'a', old_text: 'nope', new_text: 'x', summary: 's' })).error).toBe(true);
    live.ask.mockImplementation(async (_p, _c, kind: AskKind) => landed({ text: kind === AskKind.ReadFile ? 'aa' : 'written' }));
    expect((await call(client, 'feega_edit_file', { project: 'traidue', path: 'a', old_text: 'a', new_text: 'x', summary: 's' })).error).toBe(true);
    expect(askedWith(AskKind.WriteFile)).toEqual([]);
  });

  it('refuses a path the host never writes, without asking', async () => {
    const { error } = await call(await connect(), 'feega_edit_file', { project: 'traidue', path: 'package.json', content: '{}', summary: 's' });

    expect(error).toBe(true);
    expect(live.ask).not.toHaveBeenCalled();
  });

  it('is refused for someone who can only read the project', async () => {
    const { error, text } = await call(await connect({ editOrgIds: [] }), 'feega_edit_file', { project: 'traidue', path: 'a.ts', content: 'x', summary: 's' });

    expect(error).toBe(true);
    expect(text).toMatch(/permission to edit/);
    expect(live.ask).not.toHaveBeenCalled();
  });

  it('asks for a summary', async () => {
    const { tools } = await (await connect()).listTools();

    expect(JSON.stringify(tools.find((tool) => tool.name === 'feega_edit_file')?.inputSchema)).toMatch(/"required":\[[^\]]*"summary"/);
  });
});

describe('feega_undo and feega_say', () => {
  it('undoes a step by its number', async () => {
    live.ask.mockResolvedValue(landed({ text: 'undone' }));

    const { text } = await call(await connect(), 'feega_undo', { project: 'traidue', step: 3 });

    expect(text).toMatch(/undone/);
    expect(askedWith(AskKind.Undo)).toEqual([{ path: '', id: 3 }]);
  });

  it('says a message of a kind to the user', async () => {
    live.ask.mockResolvedValue(landed({ text: 'shown' }));

    await call(await connect(), 'feega_say', { project: 'traidue', text: 'Shortening the headline', kind: 'note' });

    expect(askedWith(AskKind.Say)).toEqual([{ path: '', text: 'Shortening the headline', say: SayKind.Note }]);
  });

  it('tells Claude to be briefer when the host says it spoke too much', async () => {
    live.ask.mockResolvedValue(landed({ error: 'Too many messages. Be briefer.' }));

    const { error, text } = await call(await connect(), 'feega_say', { project: 'traidue', text: 'x', kind: 'note' });

    expect(error).toBe(true);
    expect(text).toMatch(/briefer/);
  });
});

describe('what a connection may do', () => {
  const READER = { grant: Level.Read };

  it('lets a read-only connection read, and refuses everything that changes or speaks', async () => {
    const client = await connect(READER);

    expect((await call(client, 'feega_read_file', { project: 'traidue', path: 'a.ts' })).error).toBe(false);
    for (const [name, args] of [['feega_open', {}], ['feega_edit_file', { path: 'a.ts', content: 'x', summary: 's' }], ['feega_undo', { step: 1 }], ['feega_say', { text: 'x', kind: 'note' }]] as const) {
      const refused = await call(client, name, { project: 'traidue', ...args });
      expect(refused.error, name).toBe(true);
      expect(refused.text, name).toMatch(/not allowed/);
    }
    expect(askedWith(AskKind.WriteFile)).toEqual([]);
    expect(sandbox.open).not.toHaveBeenCalled();
  });
});

describe('the audit of what the agent did', () => {
  it('records one row per call, with the project, the tool and what came of it', async () => {
    live.ask.mockResolvedValue(landed({ text: 'x' }));
    clockMs = 1000;

    await call(await connect(), 'feega_read_file', { project: 'traidue', path: 'src/a.ts' });

    expect(audit).toEqual([{ orgId: MINE, userId: 'u1', client: 'Claude', projectId: 'p1', tool: 'feega_read_file', args: { project: 'traidue', path: 'src/a.ts' }, result: AuditResult.Ok, detail: '', durationMs: 0 }]);
  });

  it('keeps the size of the content, not the content', async () => {
    live.ask.mockResolvedValue(landed({ text: 'written, step 1' }));

    await call(await connect(), 'feega_edit_file', { project: 'traidue', path: 'a.ts', content: 'secret text', summary: 'Add a page' });

    expect(audit[0].args).toEqual({ project: 'traidue', path: 'a.ts', content: '11 characters', summary: 'Add a page' });
  });

  it('records a refusal with its reason', async () => {
    live.ask.mockResolvedValue(null);

    await call(await connect(), 'feega_read_file', { project: 'traidue', path: 'a.ts' });

    expect(audit[0]).toMatchObject({ result: AuditResult.Refused, detail: expect.stringMatching(/feega_open/) });
  });

  it('does not fail the tool when the audit cannot be written', async () => {
    auditFails = true;

    expect((await call(await connect(), 'feega_read_file', { project: 'traidue', path: 'a.ts' })).error).toBe(false);
  });
});
