import type { ReadFile } from '@feega/live-edit/files';
import { liveAtOf, reader } from '@feega/live-edit/live-ask';
import type { GitRun } from '../git-panel';
import { currentValue } from './content-edits';
import { Review, type ChangedField } from './content-state';
import { deployOf, type Manifest } from './manifest';

export type Author = { name: string; email: string };

type Deps = { root: string; git: GitRun; manifest: () => Manifest; today: () => string };

export type Sent = { ok: true; branch: string; commit: string } | { ok: false; reason: string };

export const CONTENT_BRANCH = 'feega/content-';

export const filesOf = (manifest: Manifest) => [...new Set(manifest.fields.map((f) => liveAtOf(f.at)?.file).filter((f): f is string => Boolean(f)))];

const NOTHING = 'There are no changes to send';
const SUBJECT_FIELDS = 'Update site content';

export const messageOf = (list: ChangedField[], note: string) => ({
  subject: `${SUBJECT_FIELDS}: ${list.length} field${list.length === 1 ? '' : 's'}`,
  body: [note.trim(), ...list.map((c) => `- ${c.group} / ${c.label}`)].filter(Boolean).join('\n')
});

const failure = (what: string, err: string) => `${what}: ${err.trim() || 'git failed'}`;

export function contentReview({ root, git, manifest, today }: Deps) {
  const now = reader(root);

  async function run(args: string[]): Promise<string> {
    const out = await git(args);
    if (out.code !== 0) {
      throw new Error(failure(`git ${args[0]}`, out.err));
    }
    return out.out.trim();
  }

  const currentBranch = () => run(['branch', '--show-current']);

  const files = () => filesOf(manifest());

  const atBase: ReadFile = async (path) => {
    const out = await git(['show', `${deployOf(manifest())}:${path}`]);
    return out.code === 0 ? out.out : null;
  };

  async function begin(): Promise<string> {
    const current = await currentBranch();
    if (current.startsWith(CONTENT_BRANCH)) {
      return current;
    }
    const branch = `${CONTENT_BRANCH}${today()}`;
    const exists = (await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])).code === 0;
    await run(exists ? ['switch', branch] : ['switch', '-c', branch]);
    return branch;
  }

  async function changed(): Promise<ChangedField[]> {
    const { fields } = manifest();
    const [was, is] = await Promise.all([Promise.all(fields.map((f) => currentValue(atBase, f))), Promise.all(fields.map((f) => currentValue(now, f)))]);

    return fields.flatMap(({ id, label, group, type, at }, i) => (was[i] !== null && is[i] !== null && was[i] !== is[i] ? [{ id, label, group, type, file: liveAtOf(at)?.file ?? '', was: was[i]!, now: is[i]! }] : []));
  }

  async function status(): Promise<Review> {
    const dirty = await run(['status', '--porcelain', '--', ...files()]);
    const ahead = Number(await run(['rev-list', '--count', `${deployOf(manifest())}..HEAD`]));

    return dirty || ahead === 0 ? Review.Editing : Review.Sent;
  }

  async function submit(note: string, author: Author): Promise<Sent> {
    const list = await changed();
    if (!list.length) {
      return { ok: false, reason: NOTHING };
    }
    try {
      const branch = await begin();
      const { subject, body } = messageOf(list, note);
      await run(['add', '--', ...files()]);
      if ((await git(['diff', '--cached', '--quiet'])).code === 0) {
        return { ok: false, reason: NOTHING };
      }
      await run(['-c', `user.name=${author.name}`, '-c', `user.email=${author.email}`, 'commit', '-q', '-m', subject, '-m', body]);

      return { ok: true, branch, commit: await run(['rev-parse', '--short', 'HEAD']) };
    } catch (error) {
      return { ok: false, reason: (error as Error).message };
    }
  }

  async function settle(): Promise<void> {
    const current = await currentBranch();
    const deploy = deployOf(manifest());
    const ahead = Number(await run(['rev-list', '--count', `${deploy}..HEAD`]));
    const same = (await git(['diff', '--quiet', deploy, '--', ...files()])).code === 0;
    if (!current.startsWith(CONTENT_BRANCH) || ahead > 0 || !same) {
      return;
    }
    await run(['checkout', '--quiet', '--', ...files()]);
    await run(['switch', '--quiet', deploy]);
    await run(['branch', '-D', current]);
  }

  return { begin, changed, status, submit, settle, branch: async () => ((await currentBranch()).startsWith(CONTENT_BRANCH) ? currentBranch() : null) };
}
