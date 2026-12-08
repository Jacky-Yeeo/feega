import { prepareInvite, runInvite, type InviteInput, type InvitePorts, type Prepared, type StepReport } from './invite-run';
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
  prepared: (state: Prepared | null, problem?: string) => unknown;
  step: (report: StepReport) => unknown;
  done: (studio: string | null) => unknown;
  sleep?: (ms: number) => Promise<void>;
  waitMs?: number;
  stepMs?: number;
};

const POLL_MS = 2000;
const WAIT_MS = 120_000;
const STEP_MS = 15_000;
const NOT_SIGNED_IN = 'Sign in to Feega first';
const UNREADABLE = 'Could not read this project';
const NO_ANSWER = 'Feega did not answer. Check your connection and try again';
const NO_ACCOUNT_API = 'This editor cannot reach Feega';

const nap = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

class NoAnswer extends Error {
  constructor() {
    super(NO_ANSWER);
  }
}

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswer()), ms);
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

  async function ready(): Promise<InviteApi | string> {
    if (!deps.api) {
      return NO_ACCOUNT_API;
    }

    return (await deps.signedIn()) ? deps.api : NOT_SIGNED_IN;
  }

  async function prepare(): Promise<void> {
    try {
      const api = await within(stepMs, ready());
      if (typeof api === 'string') {
        return void deps.prepared(null, api);
      }
      deps.prepared(await within(stepMs, prepareInvite(portsOf(api))));
    } catch (error) {
      deps.prepared(null, error instanceof NoAnswer ? NO_ANSWER : UNREADABLE);
    }
  }

  async function run(input: InviteInput): Promise<void> {
    const api = await within(stepMs, ready()).catch(() => UNREADABLE);
    if (typeof api === 'string') {
      deps.step({ step: Step.Project, result: Result.Failed, text: api });
      deps.done(null);

      return;
    }
    const outcome = await runInvite(portsOf(api), input, (report) => deps.step(report));
    deps.done(outcome.studio);
  }

  return { prepare, run };
}
