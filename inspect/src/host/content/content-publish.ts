import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ReadFile } from '@feega/live-edit/files';
import { liveAtOf } from '@feega/live-edit/live-ask';
import type { Written } from '../file-edits';
import type { GitRun } from '../git-panel';
import type { EditAsk } from '../../messages';
import { contentEdits, currentValue } from './content-edits';
import { CONTENT_BRANCH, filesOf, messageOf, type Author } from './content-review';
import { PublishStatus, SiteHost, type ChangedField, type PublishEntry } from './content-state';
import { deployOf, type Manifest } from './manifest';

type Pipeline = {
  edit: (ask: EditAsk) => Promise<Written>;
  attribute: (at: string, name: string, value: string) => Promise<Written>;
  link: (at: string, edit: { href: string }) => Promise<Written>;
};

type Deps = { root: string; git: GitRun; manifest: () => Manifest; editsAt: (dir: string) => Pipeline };

export type Outcome = { ok: true } | { ok: false; reason: string };

export type Published = { ok: true; commit: string; remote: boolean } | { ok: false; reason: string };

export const PUBLISH_TRAILER = 'Feega-Publish';
const REVERTS_TRAILER = 'Feega-Reverts';
const SUBJECT_PREFIX = 'Content: ';
const REJECTED_BRANCH = 'feega/rejected-';
const HISTORY_LIMIT = 60;
const FIELD_SEPARATOR = '\x1f';
const RECORD_SEPARATOR = '\x1e';
const MS_PER_SECOND = 1000;
const FIRST_PARENT = '1';
const SHA = /^[0-9a-f]{7,40}$/;
const PREFERRED_REMOTE = 'origin';
const IMMUTABLE_REV = /^[0-9a-f]{40}(\^)?$/;
const SHOWN = new Map<string, string | null>();
const DETAILED_ENTRIES = 20;

const NOTHING = 'There are no changes to publish';
const NOT_CONTENT_BRANCH = 'This is not a content branch';
const NOT_PUBLISHED = 'This is not a published change, or it was already undone';
const UNSENT = 'This branch has edits that were not sent yet. Send or discard them first';
const OVERLAP = 'The page changed since this was made. Ask for it to be sent again';
const REVERT_OVERLAP = 'Later changes touched the same text, so this cannot be undone on its own';

export const HOST_FILES: Record<SiteHost, string[]> = {
  [SiteHost.Vercel]: ['vercel.json', '.vercel'],
  [SiteHost.Netlify]: ['netlify.toml'],
  [SiteHost.Cloudflare]: ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc']
};

export const siteHostOf = (root: string): SiteHost | null => (Object.values(SiteHost).find((host) => HOST_FILES[host].some((file) => existsSync(join(root, file)))) ?? null);

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function describeChanges(changes: Pick<ChangedField, 'label' | 'group'>[]): string {
  const groups = new Set(changes.map((c) => c.group));
  if (changes.length === 1) {
    return `${changes[0].label.toLowerCase()} on ${changes[0].group}`;
  }

  return groups.size === 1 ? `${changes.length} fields on ${changes[0].group}` : `${changes.length} fields`;
}

const identity = ({ name, email }: Author) => ['-c', `user.name=${name}`, '-c', `user.email=${email}`];

const failure = (what: string, err: string) => `${what}: ${err.trim() || 'git failed'}`;

const isContentBranch = (branch: string) => branch.startsWith(CONTENT_BRANCH) && !branch.includes('..') && !/[\s~^:?*[\\]/.test(branch);

export function contentPublish({ root, git, manifest, editsAt }: Deps) {
  const deploy = () => deployOf(manifest());

  async function runOn(at: GitRun, args: string[]): Promise<string> {
    const out = await at(args);
    if (out.code !== 0) {
      throw new Error(failure(`git ${args[0]}`, out.err));
    }
    return out.out.trim();
  }

  const run = (args: string[]) => runOn(git, args);

  const inDir =
    (dir: string): GitRun =>
    (args) =>
      git(['-C', dir, ...args]);

  const showAt =
    (rev: string): ReadFile =>
    async (path) => {
      const key = `${root}\0${rev}\0${path}`;
      if (IMMUTABLE_REV.test(rev) && SHOWN.has(key)) {
        return SHOWN.get(key)!;
      }
      const out = await git(['show', `${rev}:${path}`]);
      const text = out.code === 0 ? out.out : null;
      IMMUTABLE_REV.test(rev) && SHOWN.set(key, text);

      return text;
    };

  async function remoteName(): Promise<string | null> {
    const names = (await run(['remote'])).split('\n').filter(Boolean);

    return names.includes(PREFERRED_REMOTE) ? PREFERRED_REMOTE : (names[0] ?? null);
  }

  async function tipOf(remote: string | null): Promise<{ local: string; from: string }> {
    const local = await run(['rev-parse', `refs/heads/${deploy()}`]);
    if (!remote) {
      return { local, from: local };
    }
    await git(['fetch', '--quiet', remote, deploy()]);
    const far = await git(['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${deploy()}`]);
    const behind = far.code === 0 && (await git(['merge-base', '--is-ancestor', local, far.out.trim()])).code === 0;

    return { local, from: behind ? far.out.trim() : local };
  }

  async function inWorktree<T>(from: string, work: (at: GitRun, dir: string) => Promise<T>): Promise<T> {
    const dir = await mkdtemp(join(tmpdir(), 'feega-publish-'));
    try {
      await run(['worktree', 'add', '--detach', '--quiet', dir, from]);
      return await work(inDir(dir), dir);
    } finally {
      await git(['worktree', 'remove', '--force', dir]);
      await rm(dir, { recursive: true, force: true });
    }
  }

  async function land(remote: string | null, local: string, commit: string): Promise<Published> {
    if (remote) {
      await run(['push', '--quiet', remote, `${commit}:refs/heads/${deploy()}`]);
    }
    const current = await run(['branch', '--show-current']);
    await (current === deploy() ? run(['merge', '--ff-only', '--quiet', commit]) : run(['update-ref', `refs/heads/${deploy()}`, commit, local]));

    return { ok: true, commit: commit.slice(0, 7), remote: remote !== null };
  }

  const reasonOf = (error: unknown) => (error as Error).message;

  async function publish(changes: ChangedField[], author: Author, note: string): Promise<Published> {
    try {
      const remote = await remoteName();
      const { local, from } = await tipOf(remote);
      const commit = await inWorktree(from, async (at, dir) => {
        const content = contentEdits({ root: dir, edits: editsAt(dir), manifest });
        for (const change of changes) {
          const set = await content.set(change.id, change.now);
          if (!set.ok) {
            throw new Error(`${change.label}: ${set.reason}`);
          }
        }
        await runOn(at, ['add', '--', ...filesOf(manifest())]);
        if ((await at(['diff', '--cached', '--quiet'])).code === 0) {
          throw new Error(NOTHING);
        }
        const body = [note.trim(), ...changes.map((c) => `- ${c.group} / ${c.label}`)].filter(Boolean).join('\n');
        await runOn(at, [...identity(author), 'commit', '-q', '-m', `${SUBJECT_PREFIX}changed ${describeChanges(changes)}`, '-m', body, '-m', `${PUBLISH_TRAILER}: auto`]);

        return runOn(at, ['rev-parse', 'HEAD']);
      });

      return await land(remote, local, commit);
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
  }

  async function changesBetween(base: string, tip: string): Promise<ChangedField[]> {
    const { fields } = manifest();
    const [was, is] = await Promise.all([Promise.all(fields.map((f) => currentValue(showAt(base), f))), Promise.all(fields.map((f) => currentValue(showAt(tip), f)))]);

    return fields.flatMap(({ id, label, group, type, at }, i) => (was[i] !== null && is[i] !== null && was[i] !== is[i] ? [{ id, label, group, type, file: liveAtOf(at)?.file ?? '', was: was[i]!, now: is[i]! }] : []));
  }

  const isDirty = async () => (await run(['status', '--porcelain', '--', ...filesOf(manifest())])) !== '';

  async function leave(branch: string): Promise<void> {
    if ((await run(['branch', '--show-current'])) === branch) {
      await run(['switch', '--quiet', deploy()]);
    }
  }

  async function checkBranch(branch: string): Promise<void> {
    if (!isContentBranch(branch) || (await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])).code !== 0) {
      throw new Error(NOT_CONTENT_BRANCH);
    }
    if ((await run(['branch', '--show-current'])) === branch && (await isDirty())) {
      throw new Error(UNSENT);
    }
  }

  async function park(changes: ChangedField[], author: Author, note: string): Promise<Outcome> {
    try {
      const branch = await run(['branch', '--show-current']);
      if (!branch.startsWith(CONTENT_BRANCH)) {
        throw new Error(NOT_CONTENT_BRANCH);
      }
      const tip = await run(['rev-parse', branch]);
      const commit = await inWorktree(tip, async (at, dir) => {
        await runOn(at, [...identity(author), 'merge', '--no-edit', '--quiet', `refs/heads/${deploy()}`]);
        const content = contentEdits({ root: dir, edits: editsAt(dir), manifest });
        for (const change of changes) {
          const set = await content.set(change.id, change.now);
          if (!set.ok) {
            throw new Error(`${change.label}: ${set.reason}`);
          }
        }
        await runOn(at, ['add', '--', ...filesOf(manifest())]);
        const { subject, body } = messageOf(changes, note);
        await runOn(at, [...identity(author), 'commit', '-q', '-m', subject, '-m', body]);

        return runOn(at, ['rev-parse', 'HEAD']);
      });
      await run(['update-ref', `refs/heads/${branch}`, commit, tip]);
      await run(['checkout', '--quiet', 'HEAD', '--', ...filesOf(manifest())]);

      return { ok: true };
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
  }

  async function approve(branch: string, author: Author): Promise<Outcome> {
    try {
      await checkBranch(branch);
      const remote = await remoteName();
      const { local, from } = await tipOf(remote);
      const changes = await changesBetween(await run(['merge-base', from, branch]), branch);
      const commit = await inWorktree(from, async (at) => {
        const merged = await at([...identity(author), 'merge', '--no-ff', '--quiet', '-m', `${SUBJECT_PREFIX}approved ${describeChanges(changes)}`, '-m', `${PUBLISH_TRAILER}: approved`, '--', branch]);
        if (merged.code !== 0) {
          throw new Error(OVERLAP);
        }

        return runOn(at, ['rev-parse', 'HEAD']);
      });
      await land(remote, local, commit);
      await leave(branch);
      await run(['branch', '-D', branch]);

      return { ok: true };
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
  }

  async function reject(branch: string): Promise<Outcome> {
    try {
      await checkBranch(branch);
      await leave(branch);
      const name = branch.slice(CONTENT_BRANCH.length);
      const taken = (await git(['rev-parse', '--verify', '--quiet', `refs/heads/${REJECTED_BRANCH}${name}`])).code === 0;
      await run(['branch', '-m', branch, `${REJECTED_BRANCH}${name}${taken ? `-${(await run(['rev-parse', '--short', branch])).trim()}` : ''}`]);

      return { ok: true };
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
  }

  async function log(): Promise<{ sha: string; time: number; by: string; parents: string[]; subject: string; body: string }[]> {
    const out = await git(['log', `refs/heads/${deploy()}`, `--max-count=${HISTORY_LIMIT}`, `--format=%H${FIELD_SEPARATOR}%at${FIELD_SEPARATOR}%an${FIELD_SEPARATOR}%P${FIELD_SEPARATOR}%B${RECORD_SEPARATOR}`]);
    if (out.code !== 0) {
      return [];
    }

    return out.out
      .split(RECORD_SEPARATOR)
      .map((record) => record.trim())
      .filter(Boolean)
      .map((record) => {
        const [sha, at, by, parents, body] = record.split(FIELD_SEPARATOR);

        return { sha, time: Number(at) * MS_PER_SECOND, by, parents: parents.split(' ').filter(Boolean), subject: body.split('\n')[0], body };
      });
  }

  const trailerOf = (body: string, key: string) => body.match(new RegExp(`^${key}: (.+)$`, 'm'))?.[1] ?? null;

  async function published(): Promise<PublishEntry[]> {
    const commits = await log();
    const undone = new Set(commits.flatMap((c) => trailerOf(c.body, REVERTS_TRAILER) ?? []));

    const live = commits.filter((c) => trailerOf(c.body, PUBLISH_TRAILER) !== null).slice(0, DETAILED_ENTRIES);

    return Promise.all(live.map(async (c) => ({ id: c.sha, status: undone.has(c.sha) ? PublishStatus.Reverted : PublishStatus.Published, text: capitalized(c.subject.replace(SUBJECT_PREFIX, '')), time: c.time, by: c.by, commit: c.sha, fields: await changesBetween(`${c.sha}^`, c.sha) })));
  }

  async function waiting(): Promise<PublishEntry[]> {
    const names = (await run(['for-each-ref', '--format=%(refname:short)', `refs/heads/${CONTENT_BRANCH}*`])).split('\n').filter(Boolean);
    const entries = await Promise.all(
      names.map(async (branch): Promise<PublishEntry | null> => {
        const ahead = Number(await run(['rev-list', '--count', `${deploy()}..${branch}`]));
        if (ahead === 0) {
          return null;
        }
        const [, time, by, body] = (await run(['log', '-1', `--format=%H${FIELD_SEPARATOR}%at${FIELD_SEPARATOR}%an${FIELD_SEPARATOR}%b`, branch])).split(FIELD_SEPARATOR);
        const fields = await changesBetween(await run(['merge-base', `refs/heads/${deploy()}`, branch]), branch);
        const note = body.split('\n').filter((line) => line.trim() && !line.startsWith('- ')).join(' ');

        return { id: branch, status: PublishStatus.Waiting, text: capitalized(`changed ${describeChanges(fields)}`), time: Number(time) * MS_PER_SECOND, by, branch, note, fields };
      })
    );

    return entries.filter((e): e is PublishEntry => e !== null);
  }

  async function entries(): Promise<PublishEntry[]> {
    const [live, pending] = await Promise.all([published(), waiting()]);

    return [...pending, ...live].sort((a, b) => b.time - a.time);
  }

  async function undo(commit: string, author: Author): Promise<Outcome> {
    try {
      if (!SHA.test(commit)) {
        throw new Error(NOT_PUBLISHED);
      }
      const sha = await run(['rev-parse', '--verify', `${commit}^{commit}`]);
      const entry = (await published()).find((e) => e.commit === sha);
      if (entry?.status !== PublishStatus.Published) {
        throw new Error(NOT_PUBLISHED);
      }
      const remote = await remoteName();
      const { local, from } = await tipOf(remote);
      const merge = (await log()).find((c) => c.sha === sha)!.parents.length > 1;
      const made = await inWorktree(from, async (at) => {
        const reverted = await at(['revert', '--no-commit', ...(merge ? ['-m', FIRST_PARENT] : []), sha]);
        if (reverted.code !== 0) {
          throw new Error(REVERT_OVERLAP);
        }
        await runOn(at, [...identity(author), 'commit', '-q', '-m', `Revert: ${entry.text}`, '-m', `${REVERTS_TRAILER}: ${sha}`]);

        return runOn(at, ['rev-parse', 'HEAD']);
      });
      await land(remote, local, made);

      return { ok: true };
    } catch (error) {
      return { ok: false, reason: reasonOf(error) };
    }
  }

  return { publish, park, approve, reject, undo, entries, remote: async () => (await remoteName().catch(() => null)) !== null };
}
