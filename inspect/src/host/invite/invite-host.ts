import { prepareInvite, runInvite, type InviteInput, type InvitePorts, type Prepared, type StepReport } from './invite-run';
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
};

const POLL_MS = 2000;
const WAIT_MS = 120_000;
const NOT_SIGNED_IN = 'Sign in to Feega first';
const UNREADABLE = 'Could not read this project';
const NO_ACCOUNT_API = 'This editor cannot reach Feega';

const nap = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function inviteHost(deps: InviteHostDeps) {
  const sleep = deps.sleep ?? nap;
  const waitMs = deps.waitMs ?? WAIT_MS;

  function portsOf(api: InviteApi): InvitePorts {
    return {
      feega: deps.feega,
      files: deps.files,
      git: deps.git,
      write: deps.write,
      cloud: {
        status: api.status,
        askAdmin: api.askAdmin,
        registerSite: api.registerSite,
        putKeys: api.putKeys,
        invite: api.invite,
        studioUrl: api.studioUrl,
        connectGithub: async () => {
          deps.openExternal(api.connectUrl);
          for (let waited = 0; waited < waitMs; waited += POLL_MS) {
            await sleep(POLL_MS);
            if ((await api.status()).github) {
              return true;
            }
          }

          return false;
        }
      }
    };
  }

  async function ready(): Promise<InviteApi | null> {
    if (!deps.api) {
      deps.prepared(null, NO_ACCOUNT_API);

      return null;
    }
    if (!(await deps.signedIn())) {
      deps.prepared(null, NOT_SIGNED_IN);

      return null;
    }

    return deps.api;
  }

  async function prepare(): Promise<void> {
    const api = await ready();
    if (!api) {
      return;
    }
    const state = await prepareInvite(portsOf(api)).catch(() => null);
    state ? deps.prepared(state) : deps.prepared(null, UNREADABLE);
  }

  async function run(input: InviteInput): Promise<void> {
    const api = await ready();
    if (!api) {
      return;
    }
    const outcome = await runInvite(portsOf(api), input, (report) => deps.step(report));
    deps.done(outcome.studio);
  }

  return { prepare, run };
}
