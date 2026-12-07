import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from './tools';
import { Surface, ToolRefusal, type CloudPort, type Landed, type LivePort, type Place, type ProjectInfo, type ProjectsPort, type RepoPort, ProjectSandbox } from './ports';

const MINE = 'org-mine';
const THEIRS = 'org-theirs';

const project = (over: Partial<ProjectInfo>): ProjectInfo => ({
  id: 'p1',
  orgId: MINE,
  name: 'Landing',
  repo: 'acme/landing',
  branch: 'main',
  lastEditedAt: '2026-12-03T10:00:00.000Z',
  lastEditedBy: 'Andrea',
  ...over
});

const RELAY_PLACE: Place = { surface: Surface.Relay, seenAt: '2026-12-05T10:00:00.000Z', session: 'abcdefghij' };
const CLOUD_PLACE: Place = { surface: Surface.Cloud, seenAt: '2026-12-05T10:00:00.000Z', session: null };
const MINE_PROJECT = project({});
const NO_REPO = project({ id: 'p2', name: 'Scratch', repo: null, branch: null });
const THEIRS_PROJECT = project({ id: 'p9', orgId: THEIRS, name: 'Secret' });

let projects: ProjectsPort;
let repo: RepoPort;
let live: LivePort;
let cloud: CloudPort;

const agentPorts = () => ({ sandbox: { status: vi.fn(), open: vi.fn(), chooseApp: vi.fn() }, clock: { now: () => 0, sleep: async () => undefined }, audit: { record: async () => undefined } });

const connect = async (orgIds = [MINE], editOrgIds = orgIds) => {
  const server = buildServer({ projects, repo, live, cloud, ...agentPorts() }, { userId: 'u1', orgIds, editOrgIds });
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(far), client.connect(near)]);

  return client;
};

const call = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string; data?: string; mimeType?: string }[] };

  return { error: Boolean(result.isError), text: result.content.map((part) => part.text ?? '').join(''), content: result.content };
};

beforeEach(() => {
  const all = [MINE_PROJECT, NO_REPO, THEIRS_PROJECT];
  projects = {
    list: vi.fn(async (orgIds: string[]) => all.filter((p) => orgIds.includes(p.orgId)).map((p) => ({ ...p, sandbox: ProjectSandbox.NeverOpened, attached: false, viewers: 0 }))),
    find: vi.fn(async (orgIds: string[], ref: string) => all.find((p) => orgIds.includes(p.orgId) && (p.id === ref || p.name.toLowerCase() === ref.toLowerCase())) ?? null),
    presence: vi.fn(async () => [{ name: 'Marco', surface: 'cloud' as const, device: null, since: '2026-12-03T10:05:00.000Z' }])
  };
  repo = {
    read: vi.fn(async () => 'export const a = 1;\nexport const b = 2;\n'),
    edit: vi.fn(async () => ({ commitUrl: 'https://github.com/acme/landing/commit/abc' }))
  };
  live = { ask: vi.fn(async () => null), places: vi.fn(async () => []) };
  cloud = { link: vi.fn(async () => ({ ok: true as const, url: 'https://oh.feega.app/app/p/acme--landing?ref=main' })), liveLink: (session: string) => `https://oh.feega.app/s/${session}` };
});

describe('tool list', () => {
  it('exposes the eight tools of the editor and the nine of the remote agent', async () => {
    const { tools } = await (await connect()).listTools();

    expect(tools.map((tool) => tool.name).filter((name) => !name.startsWith('feega_')).sort()).toEqual(['changes', 'edit_file', 'list_projects', 'open_project', 'project_activity', 'read_file', 'screenshot', 'selection']);
  });
});

describe('directory review', () => {
  const READ_ONLY = ['list_projects', 'project_activity', 'read_file', 'selection', 'changes', 'screenshot'];
  const NAMES_OTHER_TOOLS = /\b(call|run|use|then)\b[^.]*\b(list_projects|project_activity|read_file|edit_file|selection|changes|screenshot)\b/i;

  it('gives every tool a title', async () => {
    const { tools } = await (await connect()).listTools();

    for (const tool of tools) {
      expect(tool.annotations?.title, tool.name).toBeTruthy();
    }
  });

  it('marks every tool read-only or says whether it is destructive, never both', async () => {
    const { tools } = await (await connect()).listTools();

    for (const tool of tools) {
      const { readOnlyHint, destructiveHint } = tool.annotations ?? {};
      expect(readOnlyHint === true || destructiveHint !== undefined, tool.name).toBe(true);
      expect(readOnlyHint === true && destructiveHint === true, tool.name).toBe(false);
    }
  });

  it('marks read tools read-only and edit_file destructive', async () => {
    const { tools } = await (await connect()).listTools();
    const hint = (name: string) => tools.find((tool) => tool.name === name)?.annotations;

    for (const name of READ_ONLY) {
      expect(hint(name)?.readOnlyHint, name).toBe(true);
    }
    expect(hint('edit_file')).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true });
  });

  it('tells the client which tools reach outside Feega', async () => {
    const { tools } = await (await connect()).listTools();
    const open = tools.filter((tool) => tool.annotations?.openWorldHint).map((tool) => tool.name).sort();

    expect(open).toEqual(['edit_file', 'read_file']);
  });

  it('never tells Claude to call another tool', async () => {
    const { tools } = await (await connect()).listTools();

    for (const tool of tools) {
      expect(tool.description, tool.name).not.toMatch(NAMES_OTHER_TOOLS);
      expect(JSON.stringify(tool.inputSchema), tool.name).not.toMatch(NAMES_OTHER_TOOLS);
    }
  });
});

describe('list_projects', () => {
  it('lists only the projects of the caller orgs', async () => {
    const { text } = await call(await connect(), 'list_projects');

    expect(text).toContain('Landing');
    expect(text).toContain('Scratch');
    expect(text).not.toContain('Secret');
    expect(projects.list).toHaveBeenCalledWith([MINE]);
  });

  it('lists nothing for a caller with no org', async () => {
    const { text } = await call(await connect([]), 'list_projects');

    expect(JSON.parse(text)).toEqual([]);
  });
});

describe('project_activity', () => {
  it('reports who is on the project and the last edit', async () => {
    const { text } = await call(await connect(), 'project_activity', { project: 'Landing' });

    expect(JSON.parse(text)).toMatchObject({ project: 'Landing', lastEditedBy: 'Andrea', presence: [{ name: 'Marco', surface: 'cloud' }] });
  });

  it('does not find a project of another org', async () => {
    const result = await call(await connect(), 'project_activity', { project: 'Secret' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('not found');
  });

  it('does not trust a port that leaks a foreign project', async () => {
    projects.find = vi.fn(async () => THEIRS_PROJECT);
    const result = await call(await connect(), 'project_activity', { project: 'Secret' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('not found');
  });
});

describe('read_file', () => {
  it('reads from the project repo and branch', async () => {
    const { text, error } = await call(await connect(), 'read_file', { project: 'Landing', path: 'src/a.ts' });

    expect(error).toBe(false);
    expect(text).toContain('export const a = 1;');
    expect(repo.read).toHaveBeenCalledWith({ repo: 'acme/landing', branch: 'main', userId: 'u1' }, 'src/a.ts');
  });

  it('says clearly when the project has no GitHub repo', async () => {
    const result = await call(await connect(), 'read_file', { project: 'Scratch', path: 'a.ts' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('no GitHub repo');
    expect(repo.read).not.toHaveBeenCalled();
  });

  it('relays the refusal when Feega cannot reach the repo', async () => {
    repo.read = vi.fn(async () => {
      throw new ToolRefusal('Feega cannot reach acme/landing. Install the Feega GitHub App on it.');
    });
    const result = await call(await connect(), 'read_file', { project: 'Landing', path: 'a.ts' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('Install the Feega GitHub App');
  });

  it('refuses a project of another org', async () => {
    const result = await call(await connect(), 'read_file', { project: 'Secret', path: 'a.ts' });

    expect(result.error).toBe(true);
    expect(repo.read).not.toHaveBeenCalled();
  });
});

describe('edit_file', () => {
  it('commits the new content with the Feega MCP message', async () => {
    const { text, error } = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'new', summary: 'Rename a' });

    expect(error).toBe(false);
    expect(text).toContain('https://github.com/acme/landing/commit/abc');
    expect(repo.edit).toHaveBeenCalledWith({ repo: 'acme/landing', branch: 'main', userId: 'u1' }, { path: 'src/a.ts', content: 'new', message: 'Edit via Feega MCP: Rename a' });
  });

  it('replaces one exact snippet', async () => {
    await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', old_text: 'a = 1', new_text: 'a = 5', summary: 'Bump a' });

    expect(repo.edit).toHaveBeenCalledWith(expect.anything(), { path: 'src/a.ts', content: 'export const a = 5;\nexport const b = 2;\n', message: 'Edit via Feega MCP: Bump a' });
  });

  it('refuses a snippet that is not in the file', async () => {
    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', old_text: 'zzz', new_text: 'a', summary: 's' });

    expect(result.error).toBe(true);
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('refuses a snippet that appears twice', async () => {
    repo.read = vi.fn(async () => 'x x');
    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'a.ts', old_text: 'x', new_text: 'y', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('more than once');
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('needs either content or a snippet', async () => {
    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'a.ts', summary: 's' });

    expect(result.error).toBe(true);
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('refuses when the project has no repo', async () => {
    const result = await call(await connect(), 'edit_file', { project: 'Scratch', path: 'a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('no GitHub repo');
  });

  it('relays the refusal when Feega cannot write to the repo', async () => {
    repo.edit = vi.fn(async () => {
      throw new ToolRefusal('Feega cannot reach acme/landing. Install the Feega GitHub App on it.');
    });
    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('Install the Feega GitHub App');
  });

  it('never edits a project of another org', async () => {
    const result = await call(await connect(), 'edit_file', { project: 'Secret', path: 'a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(repo.edit).not.toHaveBeenCalled();
  });
});

describe('write access', () => {
  it('refuses edit_file to a member who can only view', async () => {
    const result = await call(await connect([MINE], []), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('permission');
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('still lets a viewer read', async () => {
    const result = await call(await connect([MINE], []), 'read_file', { project: 'Landing', path: 'src/a.ts' });

    expect(result.error).toBe(false);
  });

  it.each(['package.json', '.github/workflows/ci.yml', '.vscode/tasks.json', '.husky/pre-commit', '.npmrc', '.env', '.ENV.local', 'apps/web/package.json', '.GitHub/workflows/x.yml', '.env ', 'a\\.github\\x.yml', 'package-lock.json', 'keys/ID_RSA.pub'])('refuses to write %s', async (path) => {
    const result = await call(await connect(), 'edit_file', { project: 'Landing', path, content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('Feega does not write');
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('writes an ordinary source file', async () => {
    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/lib/Card.svelte', content: 'x', summary: 's' });

    expect(result.error).toBe(false);
  });

  it.each(['.env', 'config/.env.production', 'keys/id_rsa', 'cert.pem', '.git/config'])('refuses to read %s', async (path) => {
    const result = await call(await connect(), 'read_file', { project: 'Landing', path });

    expect(result.error).toBe(true);
    expect(repo.read).not.toHaveBeenCalled();
  });
});

describe('session writes', () => {
  const landed = (): Landed => ({ text: 'written', png: null, place: RELAY_PLACE });

  it('refuses a viewer a write into the open session, and never asks the session', async () => {
    live.ask = vi.fn(async () => landed());

    const result = await call(await connect([MINE], []), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('permission');
    expect(live.ask).not.toHaveBeenCalled();
  });

  it('refuses a write into the session of a project of another team', async () => {
    live.ask = vi.fn(async () => landed());

    const result = await call(await connect([MINE], [MINE]), 'edit_file', { project: 'Secret', path: 'src/a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(live.ask).not.toHaveBeenCalled();
  });

  it('refuses a member of one team a write into a project of a team where they only view', async () => {
    projects.find = vi.fn(async () => project({ orgId: THEIRS, name: 'Theirs' }));
    live.ask = vi.fn(async () => landed());

    const result = await call(await connect([MINE, THEIRS], [MINE]), 'edit_file', { project: 'Theirs', path: 'src/a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(live.ask).not.toHaveBeenCalled();
  });

  it.each(['package.json', '.github/workflows/ci.yml', '.vscode/tasks.json', '.env', 'src/../.npmrc', '.env::$DATA'])('refuses to write %s into the session', async (path) => {
    live.ask = vi.fn(async () => landed());

    const result = await call(await connect(), 'edit_file', { project: 'Landing', path, content: 'x', summary: 's' });

    expect(result.error).toBe(true);
    expect(live.ask).not.toHaveBeenCalled();
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it.each(['.env', 'keys/id_rsa', '.git/config', '.NPMRC'])('refuses to read %s from the session', async (path) => {
    live.ask = vi.fn(async () => ({ text: 'secret', png: null, place: RELAY_PLACE }));

    const result = await call(await connect(), 'read_file', { project: 'Landing', path });

    expect(result.error).toBe(true);
    expect(live.ask).not.toHaveBeenCalled();
  });

  it('still reads package.json from the session', async () => {
    live.ask = vi.fn(async () => ({ text: '{}', png: null, place: RELAY_PLACE }));

    const result = await call(await connect(), 'read_file', { project: 'Landing', path: 'package.json' });

    expect(result.error).toBe(false);
    expect(result.text).toBe('{}');
  });
});

describe('live tools', () => {
  const NO_SESSION = 'Nothing is open to ask';
  const answering = (answer: { text: string | null; png: string | null }) => (live.ask = vi.fn(async () => ({ ...answer, place: RELAY_PLACE })));

  it.each(['selection', 'changes', 'screenshot'])('%s says nothing is open when no surface can answer', async (name) => {
    const result = await call(await connect(), name, { project: 'Landing' });

    expect(result.error).toBe(false);
    expect(result.text).toContain(NO_SESSION);
    expect(result.text).toContain('Live link');
    expect(result.text).toContain('browser');
  });

  it('selection returns what is selected, asking for the selection of that project', async () => {
    answering({ text: 'src/Card.svelte:9:2', png: null });

    expect((await call(await connect(), 'selection', { project: 'Landing' })).text).toContain('src/Card.svelte:9:2');
    expect(live.ask).toHaveBeenCalledWith(MINE_PROJECT, { userId: 'u1', orgIds: [MINE], editOrgIds: [MINE] }, 'selection');
  });

  it('selection says so when nothing is selected', async () => {
    answering({ text: null, png: null });

    expect((await call(await connect(), 'selection', { project: 'Landing' })).text).toContain('Nothing is selected');
  });

  it('changes returns the rows of the Changes tab', async () => {
    answering({ text: '[{"at":"src/Card.svelte:9:2","prop":"color","value":"red"}]', png: null });

    const result = await call(await connect(), 'changes', { project: 'Landing' });

    expect(result.text).toContain('src/Card.svelte:9:2');
    expect(live.ask).toHaveBeenCalledWith(MINE_PROJECT, expect.anything(), 'changes');
  });

  it('changes says there are none', async () => {
    answering({ text: null, png: null });

    expect((await call(await connect(), 'changes', { project: 'Landing' })).text).toContain('no unsaved changes');
  });

  it('screenshot returns an image', async () => {
    answering({ text: null, png: 'AAAA' });

    const { content } = await call(await connect(), 'screenshot', { project: 'Landing' });

    expect(content[0]).toMatchObject({ type: 'image', mimeType: 'image/png', data: 'AAAA' });
  });

  it('screenshot says so when the host sent no picture', async () => {
    answering({ text: null, png: null });

    expect((await call(await connect(), 'screenshot', { project: 'Landing' })).text).toContain('did not return a screenshot');
  });

  it('relays the refusal when no surface could answer', async () => {
    live.ask = vi.fn(async () => {
      throw new ToolRefusal('Feega could not get an answer. cloud: closed.');
    });

    const result = await call(await connect(), 'selection', { project: 'Landing' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('could not get an answer');
  });

  it('never asks about a project of another org', async () => {
    const result = await call(await connect(), 'selection', { project: 'Secret' });

    expect(result.error).toBe(true);
    expect(live.ask).not.toHaveBeenCalled();
  });
});

describe('files of an open session', () => {
  const landed = (over: Partial<Landed> = {}): Landed => ({ text: 'written', png: null, place: RELAY_PLACE, ...over });
  const asked = () => (live.ask as ReturnType<typeof vi.fn>).mock.calls;

  it('edit_file writes into the open session and says where it landed', async () => {
    live.ask = vi.fn(async () => landed());

    const { text, error } = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'new', summary: 'Rename a' });

    expect(error).toBe(false);
    expect(text).toContain('written in the open session');
    expect(text).toContain('live now');
    expect(text).toContain('Live link');
    expect(live.ask).toHaveBeenCalledWith(MINE_PROJECT, { userId: 'u1', orgIds: [MINE], editOrgIds: [MINE] }, 'write_file', { path: 'src/a.ts', content: 'new' });
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('edit_file names the Cloud tab when that is where it landed', async () => {
    live.ask = vi.fn(async () => landed({ place: CLOUD_PLACE }));

    const { text } = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'new', summary: 's' });

    expect(text).toContain('Feega Cloud');
  });

  it('edit_file replaces a snippet in the working copy of the session, not in GitHub', async () => {
    live.ask = vi.fn(async (_p, _c, kind) => (kind === 'read_file' ? landed({ text: 'export const a = 1;\n' }) : landed()));

    await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', old_text: 'a = 1', new_text: 'a = 5', summary: 'Bump a' });

    expect(asked().map(([, , kind, args]) => [kind, args])).toEqual([
      ['read_file', { path: 'src/a.ts' }],
      ['write_file', { path: 'src/a.ts', content: 'export const a = 5;\n' }]
    ]);
    expect(repo.read).not.toHaveBeenCalled();
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('edit_file refuses a snippet the working copy of the session does not have', async () => {
    live.ask = vi.fn(async () => landed({ text: 'something else' }));

    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', old_text: 'a = 1', new_text: 'a = 5', summary: 's' });

    expect(result.error).toBe(true);
    expect(asked()).toHaveLength(1);
  });

  it('edit_file commits to GitHub only when no session is open, and says so', async () => {
    const { text } = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'new', summary: 's' });

    expect(text).toContain('Committed to acme/landing@main');
    expect(text).toContain('No Feega session is open');
    expect(repo.edit).toHaveBeenCalled();
  });

  it('edit_file does not fall back to GitHub when the session is open but did not answer', async () => {
    live.ask = vi.fn(async () => {
      throw new ToolRefusal('Feega could not get an answer. relay: the connection failed.');
    });

    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'new', summary: 's' });

    expect(result.error).toBe(true);
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('edit_file relays the reason the session refused the write', async () => {
    live.ask = vi.fn(async () => landed({ text: null, error: 'disk full' }));

    const result = await call(await connect(), 'edit_file', { project: 'Landing', path: 'src/a.ts', content: 'new', summary: 's' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('disk full');
  });

  it('edit_file works in a session of a project with no GitHub repo', async () => {
    live.ask = vi.fn(async () => landed());

    const result = await call(await connect(), 'edit_file', { project: 'Scratch', path: 'a.ts', content: 'x', summary: 's' });

    expect(result.error).toBe(false);
  });

  it('read_file reads the working copy of the open session', async () => {
    live.ask = vi.fn(async () => landed({ text: 'from the session' }));

    const { text } = await call(await connect(), 'read_file', { project: 'Landing', path: 'src/a.ts' });

    expect(text).toBe('from the session');
    expect(live.ask).toHaveBeenCalledWith(MINE_PROJECT, expect.anything(), 'read_file', { path: 'src/a.ts' });
    expect(repo.read).not.toHaveBeenCalled();
  });

  it('read_file says the file is missing in the session instead of reading GitHub', async () => {
    live.ask = vi.fn(async () => landed({ text: null, error: 'src/a.ts does not exist in the open session.' }));

    const result = await call(await connect(), 'read_file', { project: 'Landing', path: 'src/a.ts' });

    expect(result.error).toBe(true);
    expect(result.text).toContain('does not exist');
    expect(repo.read).not.toHaveBeenCalled();
  });

  it.each(['../outside.txt', '/etc/passwd', '.env', 'app/.env.local', '.git/config'])('refuses %s for read and write before anything is asked or committed', async (path) => {
    const client = await connect();

    const read = await call(client, 'read_file', { project: 'Landing', path });
    const write = await call(client, 'edit_file', { project: 'Landing', path, content: 'x', summary: 's' });

    expect([read.error, write.error]).toEqual([true, true]);
    expect(live.ask).not.toHaveBeenCalled();
    expect(repo.read).not.toHaveBeenCalled();
    expect(repo.edit).not.toHaveBeenCalled();
  });

  it('only members of the project team reach its session', async () => {
    live.ask = vi.fn(async () => landed());
    const client = await connect([MINE]);

    const read = await call(client, 'read_file', { project: 'Secret', path: 'a.ts' });
    const write = await call(client, 'edit_file', { project: 'Secret', path: 'a.ts', content: 'x', summary: 's' });
    const stranger = await call(await connect([]), 'edit_file', { project: 'Landing', path: 'a.ts', content: 'x', summary: 's' });

    expect([read.error, write.error, stranger.error]).toEqual([true, true, true]);
    expect(live.ask).not.toHaveBeenCalled();
  });
});

describe('open_project', () => {
  it('returns the Cloud link and tells Claude to hand it to the user and wait', async () => {
    const { text, error } = await call(await connect(), 'open_project', { project: 'Landing' });

    expect(error).toBe(false);
    expect(text).toContain('https://oh.feega.app/app/p/acme--landing?ref=main');
    expect(text).toMatch(/give (this|the) link to the user/i);
    expect(text).toMatch(/wait/i);
    expect(text).toContain('GitHub');
    expect(cloud.link).toHaveBeenCalledWith(MINE_PROJECT, { userId: 'u1', orgIds: [MINE], editOrgIds: [MINE] });
  });

  it('also returns the Live link when a session is already open, and says edits will land there', async () => {
    live.places = vi.fn(async () => [RELAY_PLACE]);

    const { text } = await call(await connect(), 'open_project', { project: 'Landing' });

    expect(text).toContain('https://oh.feega.app/s/abcdefghij');
    expect(text).toContain('already open');
  });

  it('says a Cloud tab is already open', async () => {
    live.places = vi.fn(async () => [CLOUD_PLACE]);

    const { text } = await call(await connect(), 'open_project', { project: 'Landing' });

    expect(text).toContain('already open');
    expect(text).toContain('Cloud');
  });

  it('returns the reason when the plan does not allow Cloud', async () => {
    cloud.link = vi.fn(async () => ({ ok: false as const, reason: 'Feega Cloud needs a paid plan for your team.' }));

    const { text } = await call(await connect(), 'open_project', { project: 'Landing' });

    expect(text).toContain('Feega Cloud needs a paid plan');
    expect(text).not.toContain('oh.feega.app/app/p/');
  });

  it('still returns the Live link when Cloud is not allowed but a session is open', async () => {
    cloud.link = vi.fn(async () => ({ ok: false as const, reason: 'Feega Cloud needs a paid plan for your team.' }));
    live.places = vi.fn(async () => [RELAY_PLACE]);

    const { text } = await call(await connect(), 'open_project', { project: 'Landing' });

    expect(text).toContain('https://oh.feega.app/s/abcdefghij');
    expect(text).toContain('paid plan');
  });

  it('never opens a project of another team', async () => {
    const result = await call(await connect(), 'open_project', { project: 'Secret' });

    expect(result.error).toBe(true);
    expect(cloud.link).not.toHaveBeenCalled();
  });
});
