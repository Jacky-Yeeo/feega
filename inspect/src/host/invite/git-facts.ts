import type { GitRun } from '../git-panel';
import type { InvitePorts } from './invite-run';

const GIT_OK = 0;

async function ask(run: GitRun, args: string[]): Promise<string | null> {
  const out = await run(args).catch(() => null);
  const text = out?.code === GIT_OK ? out.out.trim() : '';

  return text || null;
}

export const gitFacts = (run: GitRun): InvitePorts['git'] => ({
  remote: () => ask(run, ['remote', 'get-url', 'origin']),
  remoteHead: () => ask(run, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']),
  branch: () => ask(run, ['rev-parse', '--abbrev-ref', 'HEAD'])
});
