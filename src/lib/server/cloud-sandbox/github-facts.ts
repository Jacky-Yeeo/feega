export type Github = { headOf: (repo: string, ref: string) => Promise<string>; token: () => Promise<string> };

export type GithubFacts = { sha: string | null; githubToken: string };

const DEFAULT_REF = 'HEAD';

export async function githubFactsOf(hub: Github | null, repo: string): Promise<GithubFacts | null> {
  if (!hub) {
    return null;
  }

  return { sha: await hub.headOf(repo, DEFAULT_REF).catch(() => null), githubToken: await hub.token() };
}
