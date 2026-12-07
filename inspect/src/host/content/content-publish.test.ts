import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { fileEdits } from '../file-edits';
import { nodeGit } from '../node-git';
import { contentHost } from './content-host';
import { PublishStatus, Review, SiteHost, type ContentState } from './content-state';
import { copiedSite } from './fixture-site';
import { MANIFEST_FILE } from './manifest';

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const NEW_IMAGE = '/assets/office.svg';

function setup({ publish, remote = true }: { publish?: object; remote?: boolean } = {}) {
  const root = copiedSite();
  if (publish) {
    const manifest = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8'));
    writeFileSync(join(root, MANIFEST_FILE), JSON.stringify({ ...manifest, publish }, null, 2));
  }
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.name', 'Agency');
  git(root, 'config', 'user.email', 'agency@example.com');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Site');
  const bare = mkdtempSync(join(tmpdir(), 'cms-remote-'));
  git(bare, 'init', '-q', '--bare', '-b', 'main');
  if (remote) {
    git(root, 'remote', 'add', 'origin', bare);
    git(root, 'push', '-q', '-u', 'origin', 'main');
  }
  const posts: ViewMessage[] = [];
  const host = contentHost({ root, edits: fileEdits(root), editsAt: (dir) => fileEdits(dir), git: nodeGit(root), post: (m) => void posts.push(m), today: () => '2026-12-07', author: (by) => ({ name: by?.name ?? 'Cleo', email: 'cleo@client.example' }) });
  const state = () => [...posts].reverse().find((m): m is Extract<ViewMessage, { kind: ToView.ContentState }> => m.kind === ToView.ContentState)!.state as ContentState;
  const saved = () => [...posts].reverse().find((m): m is Extract<ViewMessage, { kind: ToView.ContentSaved }> => m.kind === ToView.ContentSaved)!;
  const edit = async (id: string, value: string) => void (await host.handle({ kind: ToHost.ContentSet, id, value }));
  const send = async () => void (await host.handle({ kind: ToHost.ContentSubmit, note: 'Spring copy' }));
  const onMain = (file = 'index.html') => git(root, 'show', `main:${file}`);
  const remoteMain = () => git(bare, 'rev-parse', 'main');

  return { root, bare, host, posts, state, saved, edit, send, onMain, remoteMain };
}

describe('auto-publish', () => {
  it('commits a text change to the deploy branch with a human message and pushes it', async () => {
    const { root, edit, send, onMain, remoteMain, state } = setup();

    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(git(root, 'log', 'main', '-1', '--format=%s')).toBe('Content: changed headline on Hero');
    expect(git(root, 'log', 'main', '-1', '--format=%an <%ae>')).toBe('Cleo <cleo@client.example>');
    expect(onMain()).toContain('<h1>Ship before lunch</h1>');
    expect(remoteMain()).toBe(git(root, 'rev-parse', 'main'));
    expect(state().entries.map((e) => [e.status, e.text])).toEqual([[PublishStatus.Published, 'Changed headline on Hero']]);
  });

  it('leaves the working tree on the deploy branch and drops the empty review branch', async () => {
    const { root, edit, send, state } = setup();

    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(git(root, 'branch', '--show-current')).toBe('main');
    expect(git(root, 'branch', '--list', 'feega/content-*')).toBe('');
    expect(git(root, 'status', '--porcelain')).toBe('');
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toContain('Ship before lunch');
    expect(state().changed).toEqual([]);
  });

  it('keeps an image waiting for approval on the review branch', async () => {
    const { root, edit, send, onMain, remoteMain, state } = setup();
    const before = remoteMain();

    await edit('hero.image', NEW_IMAGE);
    await send();

    expect(remoteMain()).toBe(before);
    expect(onMain()).not.toContain(NEW_IMAGE);
    expect(git(root, 'rev-list', '--count', 'main..feega/content-2026-12-07')).toBe('1');
    expect(state().review).toBe(Review.Sent);
    expect(state().entries.map((e) => e.status)).toEqual([PublishStatus.Waiting]);
  });

  it('splits one submission: text goes live, the image waits', async () => {
    const { root, edit, send, onMain, remoteMain, state } = setup();

    await edit('hero.title', 'Ship before lunch');
    await edit('hero.image', NEW_IMAGE);
    await send();

    expect(onMain()).toContain('Ship before lunch');
    expect(onMain()).not.toContain(NEW_IMAGE);
    expect(remoteMain()).toBe(git(root, 'rev-parse', 'main'));
    expect(git(root, 'branch', '--show-current')).toBe('feega/content-2026-12-07');
    expect(state().entries.map((e) => e.status).sort()).toEqual([PublishStatus.Published, PublishStatus.Waiting]);
    expect(state().changed.map((c) => c.id)).toEqual(['hero.image']);
  });

  it('follows the policy the agency set in the manifest', async () => {
    const { edit, send, onMain, state } = setup({ publish: { policy: { image: 'auto', text: 'approval' } } });

    await edit('hero.image', NEW_IMAGE);
    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(onMain()).toContain(NEW_IMAGE);
    expect(onMain()).not.toContain('Ship before lunch');
    expect(state().entries.map((e) => e.status).sort()).toEqual([PublishStatus.Published, PublishStatus.Waiting]);
  });

  it('publishes to the configured deploy branch, not the default one', async () => {
    const { root, edit, send, state } = setup({ publish: { deploy: 'live' } });
    git(root, 'branch', 'live');
    git(root, 'push', '-q', '-u', 'origin', 'live');

    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(git(root, 'log', 'live', '-1', '--format=%s')).toBe('Content: changed headline on Hero');
    expect(git(root, 'log', 'main', '-1', '--format=%s')).toBe('Site');
    expect(state().deploy).toBe('live');
  });

  it('builds on what the remote already has', async () => {
    const { root, bare, edit, send, remoteMain } = setup();
    const other = mkdtempSync(join(tmpdir(), 'cms-other-'));
    git(other, 'clone', '-q', bare, '.');
    git(other, 'config', 'user.name', 'Dev');
    git(other, 'config', 'user.email', 'dev@example.com');
    writeFileSync(join(other, 'style.css'), `${readFileSync(join(other, 'style.css'), 'utf8')}\n/* dev */\n`);
    git(other, 'commit', '-qam', 'Dev');
    git(other, 'push', '-q', 'origin', 'main');

    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(remoteMain()).toBe(git(root, 'rev-parse', 'main'));
    expect(git(root, 'log', 'main', '--format=%s', '-3')).toBe('Content: changed headline on Hero\nDev\nSite');
  });

  it('sends everything to review when the remote refuses the push', async () => {
    const { root, bare, edit, send, onMain, state, saved } = setup();
    const other = mkdtempSync(join(tmpdir(), 'cms-other-'));
    git(other, 'clone', '-q', bare, '.');
    git(other, 'config', 'user.name', 'Dev');
    git(other, 'config', 'user.email', 'dev@example.com');
    writeFileSync(join(other, 'style.css'), 'a { color: red }\n');
    git(other, 'commit', '-qam', 'Dev');
    git(other, 'push', '-q', 'origin', 'main');
    writeFileSync(join(root, 'style.css'), 'a { color: blue }\n');
    git(root, 'commit', '-qam', 'Local only');
    const mainBefore = git(root, 'rev-parse', 'main');

    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(git(root, 'rev-parse', 'main')).toBe(mainBefore);
    expect(onMain()).not.toContain('Ship before lunch');
    expect(state().entries.map((e) => e.status)).toEqual([PublishStatus.Waiting]);
    expect(saved().ok).toBe(false);
  });

  it('works without a remote and says nothing went out', async () => {
    const { root, edit, send, state } = setup({ remote: false });

    await edit('hero.title', 'Ship before lunch');
    await send();

    expect(git(root, 'log', 'main', '-1', '--format=%s')).toBe('Content: changed headline on Hero');
    expect(state().remote).toBe(false);
  });
});

describe('undo publish', () => {
  async function published() {
    const ctx = setup();
    await ctx.edit('hero.title', 'Ship before lunch');
    await ctx.send();
    const [entry] = ctx.state().entries;

    return { ...ctx, entry };
  }

  it('reverts with a new commit on top, never rewriting history', async () => {
    const { root, host, entry, state, onMain, remoteMain } = await published();
    const live = git(root, 'rev-parse', 'main');

    await host.handle({ kind: ToHost.ContentUndo, commit: entry.commit! });

    expect(onMain()).toContain('Plan your launch in an afternoon');
    expect(git(root, 'merge-base', '--is-ancestor', live, 'main')).toBe('');
    expect(git(root, 'rev-list', '--count', `${live}..main`)).toBe('1');
    expect(remoteMain()).toBe(git(root, 'rev-parse', 'main'));
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toContain('Plan your launch in an afternoon');
    expect(state().entries.map((e) => e.status)).toEqual([PublishStatus.Reverted]);
  });

  it('does not offer to undo what was already undone', async () => {
    const { root, host, entry, saved } = await published();
    await host.handle({ kind: ToHost.ContentUndo, commit: entry.commit! });
    const tip = git(root, 'rev-parse', 'main');

    await host.handle({ kind: ToHost.ContentUndo, commit: entry.commit! });

    expect(saved().ok).toBe(false);
    expect(git(root, 'rev-parse', 'main')).toBe(tip);
  });

  it('refuses a commit that is not a published change', async () => {
    const { root, host, saved } = await published();
    const site = git(root, 'rev-list', '--max-parents=0', 'main');
    const tip = git(root, 'rev-parse', 'main');

    await host.handle({ kind: ToHost.ContentUndo, commit: site });

    expect(saved().ok).toBe(false);
    expect(git(root, 'rev-parse', 'main')).toBe(tip);
  });

  it('stops and explains when a later change touched the same text', async () => {
    const { root, host, entry, edit, send, saved, state } = await published();
    await edit('hero.title', 'Ship after lunch');
    await send();
    const tip = git(root, 'rev-parse', 'main');

    await host.handle({ kind: ToHost.ContentUndo, commit: entry.commit! });

    expect(saved().ok).toBe(false);
    expect(git(root, 'rev-parse', 'main')).toBe(tip);
    expect(git(root, 'status', '--porcelain')).toBe('');
    expect(state().entries.map((e) => e.status)).toEqual([PublishStatus.Published, PublishStatus.Published]);
  });
});

describe('approval', () => {
  async function waiting() {
    const ctx = setup();
    await ctx.edit('hero.image', NEW_IMAGE);
    await ctx.send();
    const [entry] = ctx.state().entries;

    return { ...ctx, entry };
  }

  it('merges the approved change into the deploy branch and pushes it', async () => {
    const { root, host, entry, state, onMain, remoteMain } = await waiting();

    await host.handle({ kind: ToHost.ContentApprove, branch: entry.branch! });

    expect(onMain()).toContain(NEW_IMAGE);
    expect(remoteMain()).toBe(git(root, 'rev-parse', 'main'));
    expect(git(root, 'branch', '--list', 'feega/content-*')).toBe('');
    expect(git(root, 'branch', '--show-current')).toBe('main');
    expect(state().entries.map((e) => e.status)).toEqual([PublishStatus.Published]);
  });

  it('can undo an approved change like any published one', async () => {
    const { host, entry, state, onMain } = await waiting();
    await host.handle({ kind: ToHost.ContentApprove, branch: entry.branch! });

    await host.handle({ kind: ToHost.ContentUndo, commit: state().entries[0].commit! });

    expect(onMain()).not.toContain(NEW_IMAGE);
    expect(state().entries.map((e) => e.status)).toEqual([PublishStatus.Reverted]);
  });

  it('rejects by setting the branch aside and leaving the site alone', async () => {
    const { root, host, entry, state, onMain, remoteMain } = await waiting();
    const before = remoteMain();

    await host.handle({ kind: ToHost.ContentReject, branch: entry.branch! });

    expect(onMain()).not.toContain(NEW_IMAGE);
    expect(remoteMain()).toBe(before);
    expect(git(root, 'branch', '--list', 'feega/content-*')).toBe('');
    expect(git(root, 'branch', '--list', 'feega/rejected-*')).not.toBe('');
    expect(state().entries).toEqual([]);
  });

  it('refuses a branch that is not a content branch', async () => {
    const { root, host, saved } = await waiting();
    git(root, 'branch', 'feature/other', 'main');

    await host.handle({ kind: ToHost.ContentApprove, branch: 'feature/other' });

    expect(saved().ok).toBe(false);
    expect(git(root, 'rev-list', '--count', 'feature/other..main')).toBe('0');
  });

  it('does not bring back a published change that was undone, and lists only what waits', async () => {
    const { host, edit, send, state, onMain } = setup();
    await edit('hero.title', 'Ship before lunch');
    await edit('hero.image', NEW_IMAGE);
    await send();
    const waitingEntry = state().entries.find((e) => e.status === PublishStatus.Waiting)!;
    const live = state().entries.find((e) => e.status === PublishStatus.Published)!;
    await host.handle({ kind: ToHost.ContentUndo, commit: live.commit! });

    expect(state().entries.find((e) => e.status === PublishStatus.Waiting)!.fields.map((f) => f.id)).toEqual(['hero.image']);
    await host.handle({ kind: ToHost.ContentApprove, branch: waitingEntry.branch! });

    expect(onMain()).toContain(NEW_IMAGE);
    expect(onMain()).toContain('Plan your launch in an afternoon');
    expect(onMain()).not.toContain('Ship before lunch');
  });

  it('keeps the working tree showing what is live while an image waits', async () => {
    const { root, edit, send } = setup();
    await edit('hero.title', 'Ship before lunch');
    await edit('hero.image', NEW_IMAGE);
    await send();

    expect(readFileSync(join(root, 'index.html'), 'utf8')).toContain('Ship before lunch');
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toContain(NEW_IMAGE);
    expect(git(root, 'status', '--porcelain')).toBe('');
  });

  it('keeps the branch when the page changed in the meantime', async () => {
    const { root, host, entry, saved } = await waiting();
    git(root, 'switch', '-q', 'main');
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    writeFileSync(join(root, 'index.html'), html.replace('/assets/hero.svg', '/assets/team.svg'));
    git(root, 'commit', '-qam', 'Agency changes the same image');

    await host.handle({ kind: ToHost.ContentApprove, branch: entry.branch! });

    expect(saved().ok).toBe(false);
    expect(git(root, 'branch', '--list', entry.branch!)).not.toBe('');
    expect(git(root, 'status', '--porcelain')).toBe('');
  });
});

describe('field history', () => {
  it('tells who changed a draft field and when, until it is sent', async () => {
    const { host, edit, state } = setup();
    const before = Date.now();

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.image', value: NEW_IMAGE, by: { name: 'Ada' } } as never);

    const [draft] = state().changed;
    expect(draft).toMatchObject({ id: 'hero.image', file: 'index.html', by: 'Ada' });
    expect(draft.time).toBeGreaterThanOrEqual(before);
    await edit('hero.title', 'Ship before lunch');
    expect(state().changed.find((c) => c.id === 'hero.title')?.by).toBe('Cleo');
  });

  it('lists what a published change replaced and what it set', async () => {
    const { edit, send, state } = setup();
    await edit('hero.title', 'Ship before lunch');
    await send();

    const [entry] = state().entries;

    expect(entry.fields).toEqual([expect.objectContaining({ id: 'hero.title', file: 'index.html', was: 'Plan your launch in an afternoon', now: 'Ship before lunch' })]);
    expect(entry.by).toBe('Cleo');
  });
});

describe('history and notices', () => {
  it('lists published, waiting and reverted changes together', async () => {
    const { host, edit, send, state } = setup();
    await edit('hero.title', 'Ship before lunch');
    await send();
    const title = state().entries[0];
    await host.handle({ kind: ToHost.ContentUndo, commit: title.commit! });
    await edit('hero.cta.label', 'Start now');
    await send();
    await edit('hero.image', NEW_IMAGE);
    await send();

    expect(state().entries.map((e) => e.status).sort()).toEqual([PublishStatus.Published, PublishStatus.Reverted, PublishStatus.Waiting]);
  });

  it('names the hosting from its config file', async () => {
    const { root, host, state } = setup();
    writeFileSync(join(root, 'vercel.json'), '{}');

    await host.handle({ kind: ToHost.Content });

    expect(state().site).toBe(SiteHost.Vercel);
  });

  it('names no hosting when the project has no known config', async () => {
    const { host, state, root } = setup();

    await host.handle({ kind: ToHost.Content });

    expect(existsSync(join(root, 'vercel.json'))).toBe(false);
    expect(state().site).toBeNull();
  });
});

describe('policy settings', () => {
  it('writes the agency choice into the manifest and shows it', async () => {
    const { root, host, state } = setup();

    await host.handle({ kind: ToHost.ContentPolicy, policy: { image: 'auto' } as never, deploy: 'main' });

    const written = JSON.parse(readFileSync(join(root, MANIFEST_FILE), 'utf8'));
    expect(written.publish).toEqual({ deploy: 'main', policy: { image: 'auto' } });
    expect(state().policy.image).toBe('auto');
    expect(state().policy.text).toBe('auto');
  });

  it('refuses an unknown kind', async () => {
    const { root, host, saved } = setup();
    const before = readFileSync(join(root, MANIFEST_FILE), 'utf8');

    await host.handle({ kind: ToHost.ContentPolicy, policy: { poem: 'auto' } as never });

    expect(saved().ok).toBe(false);
    expect(readFileSync(join(root, MANIFEST_FILE), 'utf8')).toBe(before);
  });
});
