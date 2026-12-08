import { describe, expect, it } from 'vitest';
import { inviteHost } from './invite-host';
import type { InviteApi } from './invite-api';
import { Result, Step, type StepReport, type Prepared } from './invite-run';
import { Action, Problem, InviteProblem, RULES } from './invite-problems';
import { memoryFiles } from './memory-files';

const FILES = { 'package.json': JSON.stringify({ dependencies: { astro: '1' }, homepage: 'https://client.com' }), 'src/layouts/Layout.astro': '<body></body>' };

function setup(options: { github?: boolean[]; signedIn?: boolean; api?: boolean; status?: () => Promise<{ orgId: string; role: string; github: boolean }>; signedInCheck?: () => Promise<boolean> } = {}) {
  const log = { opened: [] as string[], steps: [] as StepReport[], prepared: [] as unknown[], accounts: [] as unknown[], done: [] as (string | null)[], written: [] as string[] };
  const statuses = [...(options.github ?? [true])];
  const api: InviteApi = {
    status: options.status ?? (async () => ({ orgId: 'o1', role: 'admin', github: statuses.length > 1 ? (statuses.shift() as boolean) : statuses[0] })),
    askAdmin: async () => {},
    registerSite: async () => {},
    putKeys: async () => {},
    invite: async () => ({ emailSent: true }),
    origin: 'https://oh.feega.app',
    connectUrl: 'https://oh.feega.app/api/cloud/github',
    studioUrl: (origin) => `https://oh.feega.app/studio/${new URL(origin).host}`
  };
  const host = inviteHost({
    api: options.api === false ? undefined : api,
    signedIn: options.signedInCheck ?? (async () => options.signedIn ?? true),
    feega: 'https://oh.feega.app',
    files: memoryFiles(FILES),
    git: { remote: async () => 'git@github.com:acme/site.git', remoteHead: async () => null, branch: async () => 'main' },
    write: async (edit) => (log.written.push(edit.path), { ok: true }),
    openExternal: (url) => void log.opened.push(url),
    prepared: (state, problem) => void log.prepared.push(state ?? problem?.message),
    account: (account) => void log.accounts.push(account),
    step: (report) => void log.steps.push(report),
    done: (studio) => void log.done.push(studio),
    sleep: async () => {},
    waitMs: 10_000,
    stepMs: 20
  });

  return { host, log };
}

describe('inviteHost', () => {
  it('prepares the form from the project without the account', async () => {
    const { host, log } = setup();
    await host.prepare();

    expect(log.prepared[0]).toMatchObject({ repo: 'acme/site', site: 'https://client.com' } satisfies Partial<Prepared>);
    expect(log.accounts).toEqual([{ ok: true, role: 'admin' }]);
  });

  it('shows the form before the account answers', async () => {
    const { host, log } = setup({ status: () => new Promise(() => {}) });
    const pending = host.prepare();
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(log.prepared).toHaveLength(1);
    expect(log.accounts).toEqual([]);
    await pending;
  });

  it('says Feega cannot be reached when the account never answers', async () => {
    const { host, log } = setup({ status: () => new Promise(() => {}) });
    await host.prepare();

    expect(log.accounts).toEqual([{ ok: false, message: RULES[Problem.Unreachable].message, action: Action.Retry }]);
    expect(RULES[Problem.Unreachable].message).toBe("Can't reach Feega right now. Your project is fine. Try again in a moment.");
  });

  it('says the server does not have invites when the routes are missing', async () => {
    const { host, log } = setup({ status: async () => Promise.reject(new InviteProblem(Problem.NotAvailable)) });
    await host.prepare();

    expect(log.accounts).toEqual([{ ok: false, message: "Client invites aren't available on this Feega server yet.", action: Action.None }]);
  });

  it('offers to sign in when signed out', async () => {
    const { host, log } = setup({ signedIn: false });
    await host.prepare();

    expect(log.prepared[0]).toMatchObject({ repo: 'acme/site' });
    expect(log.accounts).toEqual([{ ok: false, message: 'Sign in to invite a client', action: Action.SignIn }]);
  });

  it('opens the GitHub page and waits until the team is connected', async () => {
    const { host, log } = setup({ github: [false, false, false, true] });
    await host.run({ emails: ['bea@client.com'], uploadKeys: false });

    expect(log.opened).toEqual(['https://oh.feega.app/api/cloud/github']);
    expect(log.steps.find((report) => report.step === Step.Github)?.result).toBe(Result.Done);
    expect(log.done).toEqual(['https://oh.feega.app/studio/client.com']);
  });

  it('gives up waiting for GitHub after the limit', async () => {
    const { host, log } = setup({ github: [false] });
    await host.run({ emails: ['bea@client.com'], uploadKeys: false });

    expect(log.steps.find((report) => report.step === Step.Github)?.result).toBe(Result.Waiting);
    expect(log.done).toEqual([null]);
  });

  it('ends in a problem when the sign-in check throws', async () => {
    const { host, log } = setup({ signedInCheck: async () => Promise.reject(new Error('keychain locked')) });
    await host.prepare();

    expect(log.accounts).toEqual([{ ok: false, message: RULES[Problem.Unreadable].message, action: Action.Retry }]);
  });

  it('ends the run with a failed step when Feega never answers', async () => {
    const { host, log } = setup({ status: () => new Promise(() => {}) });
    await host.run({ emails: ['bea@client.com'], uploadKeys: false });

    expect(log.steps.at(-1)?.result).toBe(Result.Failed);
    expect(log.steps.at(-1)?.text).toBe(RULES[Problem.Unreachable].message);
    expect(log.done).toEqual([null]);
  });
});
