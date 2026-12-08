import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { fileEdits } from '../file-edits';
import { nodeGit } from '../node-git';
import { contentHost } from './content-host';
import { Review, type ContentState } from './content-state';
import { copiedSite } from './fixture-site';
import { MANIFEST_FILE, parseManifest } from './manifest';

const git = (root: string, ...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

function setup() {
  const root = copiedSite();
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.name', 'Agency');
  git(root, 'config', 'user.email', 'agency@example.com');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Site');
  const posts: ViewMessage[] = [];
  const edits = fileEdits(root);
  const host = contentHost({ root, edits, editsAt: (dir) => fileEdits(dir), git: nodeGit(root), post: (m) => void posts.push(m), today: () => '2026-12-07', author: () => ({ name: 'Cleo', email: 'cleo@client.example' }) });
  const state = () => [...posts].reverse().find((m): m is Extract<ViewMessage, { kind: ToView.ContentState }> => m.kind === ToView.ContentState)!.state as ContentState;
  const saved = () => [...posts].reverse().find((m): m is Extract<ViewMessage, { kind: ToView.ContentSaved }> => m.kind === ToView.ContentSaved)!;
  return { root, host, posts, state, saved, html: () => readFileSync(join(root, 'index.html'), 'utf8') };
}

describe('contentHost', () => {
  it('shows every field with its current value and the images it can pick', async () => {
    const { host, state } = setup();

    await host.handle({ kind: ToHost.Content });

    expect(state().fields).toHaveLength(20);
    expect(state().fields.find((f) => f.id === 'hero.title')).toMatchObject({ label: 'Headline', group: 'Hero', value: 'Plan your launch in an afternoon', input: 'line' });
    expect(state().fields.find((f) => f.id === 'hero.image')?.choices).toEqual(['/assets/hero.svg', '/assets/office.svg', '/assets/team.svg']);
    expect(state()).toMatchObject({ branch: null, base: 'main', review: Review.Editing, changed: [] });
  });

  it('applies a change on the content branch and reports what changed', async () => {
    const { host, state, saved, html, root } = setup();

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });

    expect(saved()).toMatchObject({ id: 'hero.title', ok: true });
    expect(html()).toContain('<h1>Ship before lunch</h1>');
    expect(git(root, 'branch', '--show-current')).toBe('feega/content-2026-12-07');
    expect(state().changed.map((c) => c.id)).toEqual(['hero.title']);
    expect(state().fields.find((f) => f.id === 'hero.title')?.value).toBe('Ship before lunch');
  });

  it('saving a field is a draft: it never commits and never moves the deploy branch', async () => {
    const { host, root } = setup();
    const deploy = git(root, 'rev-parse', 'main');

    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });
    await host.handle({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before dinner' });

    expect(git(root, 'rev-parse', 'main')).toBe(deploy);
    expect(git(root, 'rev-parse', 'HEAD')).toBe(deploy);
    expect(git(root, 'status', '--porcelain')).toContain('index.html');
  });

  it('refuses an undeclared field without touching the source or the branch', async () => {
    const { host, saved, html, root } = setup();
    const before = html();

    await host.handle({ kind: ToHost.ContentSet, id: 'footer.address', value: 'x' });

    expect(saved().ok).toBe(false);
    expect(html()).toBe(before);
    expect(git(root, 'branch', '--show-current')).toBe('main');
  });

  it('sends the work for review', async () => {
    const { host, state, root } = setup();
    await host.handle({ kind: ToHost.ContentSet, id: 'hero.image', value: '/assets/office.svg' });

    await host.handle({ kind: ToHost.ContentSubmit, note: 'Spring copy' });

    expect(state().review).toBe(Review.Sent);
    expect(git(root, 'log', '-1', '--format=%an')).toBe('Cleo');
  });

  it('lets the agency mark an element editable and writes the manifest', async () => {
    const { host, root, state, html } = setup();
    const lines = html().split('\n');
    const i = lines.findIndex((l) => l.includes('Northwind Labs'));

    await host.handle({ kind: ToHost.ContentMake, at: `index.html:${i + 1}:${lines[i].indexOf('<') + 1}`, label: 'Address', group: 'Footer' });

    const manifest = parseManifest(readFileSync(join(root, MANIFEST_FILE), 'utf8'));
    expect(manifest.ok && manifest.manifest.fields.at(-1)).toMatchObject({ id: 'footer.address', label: 'Address', type: 'paragraph', tag: 'p' });
    expect(state().fields.at(-1)?.id).toBe('footer.address');
  });

  it('explains when the project has no fields yet', async () => {
    const { host, state, root } = setup();
    rmSync(join(root, MANIFEST_FILE));

    await host.handle({ kind: ToHost.Content });

    expect(state().fields).toEqual([]);
    expect(state().problems[0]).toMatch(/nothing has been shared/i);
  });

  it('lists the problems of a broken manifest', async () => {
    const { host, state, root } = setup();
    writeFileSync(join(root, MANIFEST_FILE), JSON.stringify({ version: 1, fields: [{ id: 'X' }] }));

    await host.handle({ kind: ToHost.Content });

    expect(state().fields).toEqual([]);
    expect(state().problems.length).toBeGreaterThan(0);
  });

  it('leaves messages that are not its own', async () => {
    const { host } = setup();

    expect(await host.handle({ kind: ToHost.Undo })).toBe(false);
  });
});
