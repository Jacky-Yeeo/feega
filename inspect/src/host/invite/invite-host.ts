import { prepareInvite, runInvite, type InviteInput, type InvitePorts, type Prepared, type StepReport } from './invite-run';
import { InviteProblem, Problem, RULES, failed, problemOf, type Account, type ProblemView } from './invite-problems';
import { Result, Step } from './invite-types';
import type { Files } from './files';
import type { InviteApi } from './invite-api';
import type { Edit } from './snippet-edit';

export type InviteHostDeps = {
  api: InviteApi | undefined;
  signedIn: () => Promise<boolean>;
  feega: string;
  files: Files;
  git: InvitePorts['git'];
  write: (edit: Edit) => Promise<{ ok: true } | { ok: false; reason: string }>;
  openExternal: (url: string) => unknown;
  prepared: (state: Prepared | null, problem?: ProblemView) => unknown;
  account: (account: Account) => unknown;
  step: (report: StepReport) => unknown;
  done: (studio: string | null) => unknown;
  sleep?: (ms: number) => Promise<void>;
  waitMs?: number;
  stepMs?: number;
};

const POLL_MS = 2000;
const WAIT_MS = 120_000;
const STEP_MS = 15_000;
const nap = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function within<T>(ms: number, work: Promise<T>, onLate: Problem = Problem.Unreachable): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new InviteProblem(onLate)), ms);
  });

  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export function inviteHost(deps: InviteHostDeps) {
  const sleep = deps.sleep ?? nap;
  const waitMs = deps.waitMs ?? WAIT_MS;
  const stepMs = deps.stepMs ?? STEP_MS;

  function portsOf(api: InviteApi): InvitePorts {
    const bound = {
      status: () => within(stepMs, api.status()),
      askAdmin: (...args: Parameters<InviteApi['askAdmin']>) => within(stepMs, api.askAdmin(...args)),
      registerSite: (...args: Parameters<InviteApi['registerSite']>) => within(stepMs, api.registerSite(...args)),
      putKeys: (...args: Parameters<InviteApi['putKeys']>) => within(stepMs, api.putKeys(...args)),
      invite: (...args: Parameters<InviteApi['invite']>) => within(stepMs, api.invite(...args))
    };

    return {
      feega: deps.feega,
      files: deps.files,
      git: deps.git,
      write: deps.write,
      cloud: {
        ...bound,
        studioUrl: api.studioUrl,
        connectGithub: async () => {
          deps.openExternal(api.connectUrl);
          for (let waited = 0; waited < waitMs; waited += POLL_MS) {
            await sleep(POLL_MS);
            if ((await bound.status()).github) {
              return true;
            }
          }

          return false;
        }
      }
    };
  }

  async function ready(): Promise<InviteApi> {
    if (!deps.api) {
      throw new InviteProblem(Problem.NoAccountApi);
    }
    const signedIn = await within(stepMs, deps.signedIn(), Problem.Unreadable).catch((error) => {
      throw error instanceof InviteProblem ? error : new InviteProblem(Problem.Unreadable);
    });
    if (!signedIn) {
      throw new InviteProblem(Problem.SignedOut);
    }

    return deps.api;
  }

  async function account(): Promise<void> {
    try {
      const { role } = await within(stepMs, (await ready()).status());
      deps.account({ ok: true, role });
    } catch (error) {
      deps.account(failed(problemOf(error)));
    }
  }

  async function prepare(): Promise<void> {
    try {
      deps.prepared(await within(stepMs, prepareInvite({ files: deps.files, git: deps.git }), Problem.Unreadable));
    } catch {
      deps.prepared(null, RULES[Problem.Unreadable]);

      return;
    }
    await account();
  }

  async function run(input: InviteInput): Promise<void> {
    const api = await ready().catch((error) => problemOf(error));
    if (typeof api === 'string') {
      deps.step({ step: Step.Project, result: Result.Failed, text: RULES[api].message });
      deps.done(null);

      return;
    }
    const outcome = await runInvite(portsOf(api), input, (report) => deps.step(report));
    deps.done(outcome.studio);
  }

  return { prepare, account, run };
}
