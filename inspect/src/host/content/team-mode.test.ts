import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { fileEdits } from '../file-edits';
import { nodeGit } from '../node-git';
import { contentHost } from './content-host';
import type { ContentState } from './content-state';
import { copiedSite } from './fixture-site';
import { repoOf, teamMode, type TeamApi, type TeamDraft } from './team-mode';

const git = (root: string, ...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

const SITE = { origin: 'https://cliente.com', slug: 'cliente.com' };
const TITLE = 'Plan your launch in an afternoon';

function server(site: typeof SITE | null = SITE) {
  const drafts: TeamDraft[] = [];
  const calls: string[] = [];
  const api: TeamApi = {
    match: async (repo, branch) => (calls.push(`match ${repo} ${branch}`), site),
    drafts: async () => drafts.filter((one) => one.status !== 'gone'),
    saveDraft: async (_, route, original, text) => {
      calls.push(`save ${route} ${text}`);
      drafts.splice(0, drafts.length, ...drafts.filter((one) => !(one.route === route && one.original === original)), { route, original, text, by: 'Cleo', at: new Date().toISOString(), status: 'draft' });
    },
    publish: async (_, routes) => void calls.push(`publish ${routes.join(',')}`),
    schedule: async (_, runAt) => void calls.push(`schedule ${runAt}`)
  };

  return { api, calls, drafts };
}

function setup(api: TeamApi, remote = 'git@github.com:acme/site.git') {
  const root = copiedSite();
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.name', 'Agency');
  git(root, 'config', 'user.email', 'agency@example.com');
  git(root, 'remote', 'add', 'origin', remote);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Site');
  const posts: ViewMessage[] = [];
  const run = nodeGit(root);
  const host = contentHost({
    root,
    edits: fileEdits(root),
    editsAt: (dir) => fileEdits(dir),
    git: run,
    post: (message) => void posts.push(message),
    today: () => '2026-12-08',
    author: () => ({ name: 'Cleo', email: 'cleo@client.example' }),
    team: teamMode({ api, git: run, root })
  });
  const state = () => [...posts].reverse().find((m): m is Extract<ViewMessage, { kind: ToView.ContentState }> => m.kind === ToView.ContentState)!.state as ContentState;
  const saved = () => [...posts].reverse().find((m): m is Extract<ViewMessage, { kind: ToView.ContentSaved }> => m.kind === ToView.ContentSaved)!;

  return { root, host, state, saved, html: () => readFileSync(join(root, 'index.html'), 'utf8') };
}

describe('repoOf', () => {
  it.each([
    ['git@github.com:acme/site.git', 'acme/site'],
    ['https://github.com/acme/site.git', 'acme/site'],
    ['https://github.com/acme/site', 'acme/site'],
    ['https://user:token@github.com/acme/site.git', 'acme/site'],
    ['ssh://git@github.com/acme/site.git', 'acme/site'],
    ['https://gitlab.com/acme/site.git', null],
    ['', null]
  ])('reads %s as %s', (remote, repo) => {
    expect(repoOf(remote)).toBe(repo);
  });
});

describe('content mode of a registered site', () => {
  it('maps the project by its remote and branch', async () => {
    const { api, calls } = server();
    const { host } = setup(api);

    await host.handle({ kind: ToHost.Content });

    expect(calls).toEqual(['match acme/site main']);
  });

  it('saves a field as a team draft and leaves the working tree and git alone', async () => {
    const { api, calls } = server();
    const { host, html, root, saved } = setup(api);
    const head = git(root, 'rev-parse', 'HEAD');
    const before = html();

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    expect(saved()).toMatchObject({ id: 'hero.title', ok: true });
    expect(calls).toContain('save / Ship before lunch');
    expect(html()).toBe(before);
    expect(git(root, 'branch', '--show-current')).toBe('main');
    expect(git(root, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(root, 'status', '--porcelain')).toBe('');
  });

  it('never publishes when a field is saved, however many times', async () => {
    const { api, calls } = server();
    const { host } = setup(api);

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'One' });
    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Two' });

    expect(calls.filter((call) => call.startsWith('publish') || call.startsWith('schedule'))).toEqual([]);
  });

  it('shows the team draft in the field and lists it as changed with who made it', async () => {
    const { api } = server();
    const { host, state } = setup(api);

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    expect(state().team).toEqual(SITE);
    expect(state().fields.find((f) => f.id === 'hero.title')?.value).toBe('Ship before lunch');
    expect(state().changed).toMatchObject([{ id: 'hero.title', was: TITLE, now: 'Ship before lunch', by: 'Cleo' }]);
  });

  it('shows a draft a collaborator saved in Studio', async () => {
    const { api, drafts } = server();
    const { host, state } = setup(api);
    drafts.push({ route: '/', original: TITLE, text: 'From Studio', by: 'Ada', at: new Date().toISOString(), status: 'draft' });

    await host.handle({ kind: ToHost.Content });

    expect(state().fields.find((f) => f.id === 'hero.title')?.value).toBe('From Studio');
    expect(state().changed[0]).toMatchObject({ id: 'hero.title', by: 'Ada' });
  });

  it('ignores a draft that was already published', async () => {
    const { api, drafts } = server();
    const { host, state } = setup(api);
    drafts.push({ route: '/', original: TITLE, text: 'Done', by: 'Ada', at: '', status: 'published' });

    await host.handle({ kind: ToHost.Content });

    expect(state().fields.find((f) => f.id === 'hero.title')?.value).toBe(TITLE);
    expect(state().changed).toEqual([]);
  });

  it('publishes through the server only when asked, then leaves git alone', async () => {
    const { api, calls } = server();
    const { host, root, saved } = setup(api);
    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    await host.handle({ kind: ToHost.ContentSubmit });

    expect(calls).toContain('publish /');
    expect(saved().ok).toBe(true);
    expect(git(root, 'branch', '--show-current')).toBe('main');
    expect(git(root, 'log', '--oneline').split('\n')).toHaveLength(1);
  });

  it('schedules through the server', async () => {
    const { api, calls } = server();
    const { host } = setup(api);
    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    await host.handle({ kind: ToHost.ContentSchedule, runAt: '2030-01-01T09:00:00.000Z' });

    expect(calls).toContain('schedule 2030-01-01T09:00:00.000Z');
  });

  it('says why the server refused', async () => {
    const { api } = server();
    const { host, saved } = setup({ ...api, publish: async () => Promise.reject(new Error('The text changed in the repo')) });
    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'x1' });

    await host.handle({ kind: ToHost.ContentSubmit });

    expect(saved()).toMatchObject({ ok: false, reason: 'The text changed in the repo' });
  });

  it('keeps links and images out of the team drafts for now', async () => {
    const { api, calls } = server();
    const { host, saved } = setup(api);

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.image', value: '/assets/office.svg' });

    expect(saved().ok).toBe(false);
    expect(calls.some((call) => call.startsWith('save'))).toBe(false);
  });
});

describe('content mode without a registered site', () => {
  it.each([
    ['the team has no site for the repository', async () => server(null).api],
    ['the user is signed out', async () => ({ ...server().api, match: async () => Promise.reject(new Error('not signed in to Feega')) })]
  ])('keeps the local behaviour when %s', async (_, make) => {
    const { host, state, html, root } = setup(await make());

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    expect(state().team).toBeNull();
    expect(html()).toContain('<h1>Ship before lunch</h1>');
    expect(git(root, 'branch', '--show-current')).toBe('feega/content-2026-12-08');
  });

  it('never publishes by itself in local mode either', async () => {
    const { host, root } = setup(server(null).api);
    const head = git(root, 'rev-parse', 'main');

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    expect(git(root, 'rev-parse', 'main')).toBe(head);
    expect(git(root, 'rev-parse', 'HEAD')).toBe(head);
  });
});

describe('a developer project with no content manifest', () => {
  const noManifest = (api: TeamApi) => {
    const made = setup(api);
    rmSync(join(made.root, 'feega.content.json'));

    return made;
  };

  it('saves a text edited on the page as a team draft, not in the source', async () => {
    const { api, calls } = server();
    const { host, html, state } = noManifest(api);
    const before = html();

    await host.handle({ kind: ToHost.ContentDraft, at: 'index.html:20:11', was: TITLE, value: 'Ship before lunch' });

    expect(calls).toContain('save / Ship before lunch');
    expect(html()).toBe(before);
    expect(state().team).toEqual(SITE);
    expect(state().drafts).toMatchObject([{ route: '/', original: TITLE, text: 'Ship before lunch' }]);
    expect(state().changed).toMatchObject([{ was: TITLE, now: 'Ship before lunch', by: 'Cleo' }]);
  });

  it('publishes the drafts of the whole team only when asked', async () => {
    const { api, calls, drafts } = server();
    const { host } = noManifest(api);
    drafts.push({ route: '/about', original: 'Us', text: 'We', by: 'Ada', at: '', status: 'draft' });

    await host.handle({ kind: ToHost.ContentDraft, at: 'index.html:20:11', was: TITLE, value: 'Ship before lunch' });
    expect(calls.some((call) => call.startsWith('publish'))).toBe(false);
    await host.handle({ kind: ToHost.ContentSubmit });

    expect(calls).toContain('publish /about,/');
  });

  it('refuses markup in a draft', async () => {
    const { api, calls } = server();
    const { host, saved } = noManifest(api);

    await host.handle({ kind: ToHost.ContentDraft, at: 'index.html:20:11', was: TITLE, value: '<b>x</b>' });

    expect(saved().ok).toBe(false);
    expect(calls.some((call) => call.startsWith('save'))).toBe(false);
  });

  it('reports a successful publish with a note', async () => {
    const { api, drafts } = server();
    const { host, saved } = noManifest(api);
    drafts.push({ route: '/', original: 'a', text: 'b', by: 'Ada', at: '', status: 'draft' });

    await host.handle({ kind: ToHost.ContentSubmit });

    expect(saved()).toMatchObject({ id: '', ok: true });
    expect((saved() as { note?: string }).note).toContain('Published');
  });
});
