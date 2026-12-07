import { Denial, type Account, type Allowance } from '$lib/server/cloud-sandbox/abuse';
import { githubFactsOf, type Github } from '$lib/server/cloud-sandbox/github-facts';
import { chosenAppOf } from '$lib/server/cloud-sandbox/bootstrap';
import { Outcome, Refusal, Switched, type Deps, type Opened, type OpenInput, type Status, type SwitchInput } from '$lib/server/cloud-sandbox/service';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { Phase, type CloudPort, type Opening, type SandboxPort, type SandboxView } from './ports';

export type SandboxPortDeps = {
  engine: () => Deps | null;
  cloud: CloudPort;
  account: (userId: string) => Promise<Account>;
  allowance: (orgId: string) => Promise<Allowance>;
  nameOf: (projectId: string) => Promise<string>;
  github: (userId: string) => Promise<Github | null>;
  statusOf: (deps: Deps, input: { projectId: string }) => Promise<Status>;
  openSandbox: (deps: Deps, input: OpenInput) => Promise<Opened>;
  switchApp: (deps: Deps, input: SwitchInput) => Promise<Switched>;
};

const PHASE_OF: Record<SandboxState, Phase> = {
  [SandboxState.Creating]: Phase.Waking,
  [SandboxState.Installing]: Phase.Waking,
  [SandboxState.Starting]: Phase.Waking,
  [SandboxState.Stopping]: Phase.Waking,
  [SandboxState.Running]: Phase.Awake,
  [SandboxState.Warning]: Phase.Awake,
  [SandboxState.Stopped]: Phase.Asleep,
  [SandboxState.Deleted]: Phase.Asleep,
  [SandboxState.Failed]: Phase.Failed
};

const APP_DOWN = 'The app did not start';
const BAD_APP = 'That is not a folder of the project. Use a path like apps/web.';
const NOT_RUNNING = 'The project is not running, so there is no app to switch. Call feega_open without app first.';
const NOT_AVAILABLE = 'Feega Cloud sandboxes are not available on this server.';
const NO_GITHUB = 'Connect GitHub in Feega (oh.feega.app/app/settings/github) so the sandbox can fetch the repo, then ask again.';
const cannotRead = (repo: string) => `Feega cannot read ${repo} on GitHub with your connection. Check that your GitHub account has access to it in oh.feega.app/app/settings/github, then ask again.`;
const NO_REPO = 'This project has no GitHub repo, so it cannot run in Feega Cloud. Push it to GitHub from Feega first.';

const REFUSAL_TEXT: Record<Refusal | Denial, string> = {
  [Denial.NeedsPlan]: 'This project needs Feega Cloud to run in a sandbox. The user can upgrade at oh.feega.app/app/settings/billing, or open the project on their computer with the Feega desktop app or npx feega.',
  [Refusal.NotAllowed]: 'Feega Cloud sandboxes are not open to this team yet.',
  [Refusal.Killed]: 'Feega Cloud sandboxes are paused for everyone right now. Try again later.',
  [Refusal.Unconfigured]: NOT_AVAILABLE,
  [Refusal.NotReady]: 'Feega Cloud sandboxes are not ready on this server yet.',
  [Refusal.CapDaily]: "This team used up today's Feega Cloud sandbox hours. They come back tomorrow.",
  [Refusal.CapMonthly]: "This team used up this month's Feega Cloud sandbox hours.",
  [Refusal.NoCommit]: 'There is nothing to wake yet: open the project once in Feega Cloud (oh.feega.app), then ask again.',
  [Refusal.UnsavedChanges]: 'Another Feega Cloud sandbox has unsaved changes. Save them in Feega, then ask again.',
  [Refusal.EnvKeyMissing]: 'Environment variables cannot be decrypted on this server right now. Try again later.',
  [Refusal.EnvUnreadable]: 'A project environment variable is unreadable. The user replaces it in Environment variables on the project page in Feega, then asks again.',
  [Denial.EmailUnconfirmed]: 'Confirm your email in Feega first, then ask again.',
  [Denial.AccountTooNew]: 'New Feega accounts can start Cloud sandboxes after their first day.',
  [Denial.Paused]: 'Your Feega Cloud sandboxes are paused for review. Contact support@feega.app.',
  [Denial.LimitConcurrent]: 'You already have a Feega Cloud sandbox running for another project. Pause it in Feega, then ask again.',
  [Denial.LimitDaily]: "You used today's Feega Cloud sandbox hours. They come back within a day."
};

export function sandboxPortOf({ engine, cloud, account, allowance, nameOf, github, statusOf, openSandbox, switchApp }: SandboxPortDeps): SandboxPort {
  return {
    status: async (project): Promise<SandboxView> => {
      const deps = engine();
      if (!deps) {
        return { phase: Phase.Asleep, failure: null };
      }

      const status = await statusOf(deps, { projectId: project.id });

      return { phase: status.state === null ? Phase.Asleep : PHASE_OF[status.state], failure: status.failedReason ?? status.failedStage, appDown: status.app?.state === 'down' ? (status.app.reason ?? APP_DOWN) : null, appStarting: status.app?.state === 'starting' };
    },

    open: async (project, caller, app): Promise<Opening> => {
      const appDir = app === undefined ? null : chosenAppOf(app);
      if (app !== undefined && appDir === null) {
        return { ok: false, reason: BAD_APP };
      }

      const deps = engine();
      if (!deps) {
        return { ok: false, reason: NOT_AVAILABLE };
      }
      if (!project.repo) {
        return { ok: false, reason: NO_REPO };
      }

      const link = await cloud.link(project, caller);
      if (!link.ok) {
        return { ok: false, reason: link.reason };
      }

      const facts = await githubFactsOf(await github(caller.userId), project.repo);
      if (!facts) {
        return { ok: false, reason: NO_GITHUB };
      }
      if (!facts.sha) {
        return { ok: false, reason: cannotRead(project.repo) };
      }

      const opened = await openSandbox(deps, {
        userId: caller.userId,
        orgId: project.orgId,
        project: { id: project.id, name: project.name, repo: project.repo },
        sha: facts.sha,
        githubToken: facts.githubToken ?? null,
        account: await account(caller.userId),
        allowance: await allowance(project.orgId),
        ...(appDir !== null && { appDir })
      });
      if (opened.outcome === Outcome.Refused) {
        return { ok: false, reason: REFUSAL_TEXT[opened.why] };
      }

      return { ok: true, paused: opened.paused ? await nameOf(opened.paused) : null };
    },

    chooseApp: async (project, caller, app): Promise<Opening> => {
      const appDir = chosenAppOf(app);
      const deps = engine();
      if (appDir === null || !deps) {
        return { ok: false, reason: appDir === null ? BAD_APP : NOT_AVAILABLE };
      }

      const switched = await switchApp(deps, { projectId: project.id, orgId: project.orgId, userId: caller.userId, appDir });

      return switched === Switched.Restarted ? { ok: true, paused: null } : { ok: false, reason: NOT_RUNNING };
    }
  };
}
