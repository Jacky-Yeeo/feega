import { describe, expect, it } from 'vitest';
import { gitFacts } from './git-facts';

const run = (answers: Record<string, { code: number; out: string }>) => async (args: string[]) => ({ ...(answers[args.join(' ')] ?? { code: 128, out: '' }), err: '' });

describe('gitFacts', () => {
  it('reads the remote, its default branch and the current branch', async () => {
    const git = gitFacts(run({ 'remote get-url origin': { code: 0, out: 'git@github.com:a/b.git\n' }, 'symbolic-ref --short refs/remotes/origin/HEAD': { code: 0, out: 'origin/main\n' }, 'rev-parse --abbrev-ref HEAD': { code: 0, out: 'feature\n' } }));

    expect([await git.remote(), await git.remoteHead(), await git.branch()]).toEqual(['git@github.com:a/b.git', 'origin/main', 'feature']);
  });

  it('gives null when git fails', async () => {
    const git = gitFacts(run({}));

    expect([await git.remote(), await git.remoteHead(), await git.branch()]).toEqual([null, null, null]);
  });
});
