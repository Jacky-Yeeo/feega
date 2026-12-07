import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nodeGit } from '../node-git';
import { fileEdits } from '../file-edits';
import { contentEdits } from './content-edits';
import { contentReview } from './content-review';
import { Review } from './content-state';
import { copiedSite } from './fixture-site';
import { MANIFEST_FILE, parseManifest } from './manifest';

const git = (root: string, ...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

function repo() {
  const root = copiedSite();
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.name', 'Agency');
  git(root, 'config', 'user.email', 'agency@example.com');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'Site');
  const parsed = parseManifest(readFileSync(join(root, MANIFEST_FILE), 'utf8'));
  if (!parsed.ok) {
    throw new Error('manifest');
  }
  const manifest = () => parsed.manifest;
  const content = contentEdits({ root, edits: fileEdits(root), manifest });
  const review = contentReview({ root, git: nodeGit(root), manifest, today: () => '2026-12-07' });
  const cleo = { name: 'Cleo Rossi', email: 'cleo@client.example' };
  return { root, content, review, cleo };
}

describe('contentReview', () => {
  it('moves the work onto a dated content branch and keeps main as it was', async () => {
    const { root, review, content } = repo();
    const mainBefore = git(root, 'rev-parse', 'main');

    const branch = await review.begin();
    await content.set('hero.title', 'Ship before lunch');

    expect(branch).toBe('feega/content-2026-12-07');
    expect(git(root, 'branch', '--show-current')).toBe(branch);
    expect(git(root, 'rev-parse', 'main')).toBe(mainBefore);
  });

  it('begins twice on the same branch', async () => {
    const { review } = repo();

    expect(await review.begin()).toBe(await review.begin());
  });

  it('sends the change as one commit signed by the client, only with declared files', async () => {
    const { root, review, content, cleo } = repo();
    await review.begin();
    await content.set('hero.title', 'Ship before lunch');
    await content.set('pricing.team.price', '€59 / month');
    writeFileSync(join(root, 'notes.txt'), 'stray');

    const sent = await review.submit('Spring prices', cleo);

    expect(sent.ok).toBe(true);
    expect(git(root, 'log', '-1', '--format=%an <%ae>')).toBe('Cleo Rossi <cleo@client.example>');
    expect(git(root, 'log', '-1', '--format=%s')).toBe('Update site content: 2 fields');
    expect(git(root, 'log', '-1', '--format=%b')).toContain('Spring prices');
    expect(git(root, 'show', '--name-only', '--format=', 'HEAD')).toBe('index.html');
    expect(git(root, 'rev-list', '--count', 'main..HEAD')).toBe('1');
  });

  it('refuses to send when nothing changed', async () => {
    const { review, cleo } = repo();
    await review.begin();

    expect((await review.submit('', cleo)).ok).toBe(false);
  });

  it('does not send the same change twice', async () => {
    const { review, content, cleo } = repo();
    await review.begin();
    await content.set('hero.title', 'Ship before lunch');
    await review.submit('', cleo);

    expect((await review.submit('', cleo)).ok).toBe(false);
  });

  it('lists what changed against the base, by label', async () => {
    const { review, content } = repo();
    await review.begin();
    await content.set('hero.title', 'Ship before lunch');
    await content.set('pricing.team.price', '€59 / month');

    const changed = await review.changed();

    expect(changed.map((c) => [c.label, c.group, c.was, c.now])).toEqual([
      ['Headline', 'Hero', 'Plan your launch in an afternoon', 'Ship before lunch'],
      ['Price', 'Pricing: Team', '€49 / month', '€59 / month']
    ]);
  });

  it('is editing until sent, sent until edited again', async () => {
    const { review, content, cleo } = repo();
    await review.begin();
    expect(await review.status()).toBe(Review.Editing);

    await content.set('hero.title', 'One');
    await review.submit('', cleo);
    expect(await review.status()).toBe(Review.Sent);

    await content.set('hero.title', 'Two');
    expect(await review.status()).toBe(Review.Editing);
  });
});
