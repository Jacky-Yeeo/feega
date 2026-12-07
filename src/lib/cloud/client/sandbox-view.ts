import { GITHUB_CONNECT_ENDPOINT } from '$lib/github-account/status';
import { envPathOf, sandboxPathOf } from '$lib/projects/paths';
import type { AppChoice } from '../../../../packages/share-protocol/src/apps';
import { ProblemKind, type Problem } from './boot-view';
import { appNotice, failureText, type AppReport, type Failure } from './sandbox-failure';

export enum Phase {
  Opening = 'opening',
  Ready = 'ready',
  NoApp = 'ready-no-app',
  Warning = 'warning',
  Asleep = 'asleep',
  Failed = 'failed',
  Blocked = 'blocked'
}

export enum Action {
  None = 'none',
  OpenEditor = 'open_editor',
  Stay = 'stay',
  Wake = 'wake',
  Retry = 'retry',
  Swap = 'swap',
  ConnectGithub = 'connect_github',
  Dashboard = 'dashboard',
  EnvVars = 'env_vars',
  Upgrade = 'upgrade'
}

export type ViewInput = { state: string | null; warnInMs: number | null; member: boolean; opening?: boolean; failure?: Failure; app?: AppReport; sid?: string | null };

export type Swap = { projectId: string; label: string };

export type View = { phase: Phase; message: string; action: Action; href?: string; errorId?: string; swap?: Swap; apps?: AppChoice[] };

export type Reply = { status: number; body: Record<string, unknown> };

const MS_PER_SECOND = 1000;
const LIVE = 'Your project is live.';
const HOST_OFFLINE = 'Host offline. Read only.';
const SERVER_ERROR_FROM = 500;
const CLIENT_ERROR_FROM = 400;
const REFUSED = 'refused';
const ERROR_ID = /^[0-9a-f]{16}$/;
const DASHBOARD_PATH = '/app';
const VARIABLE_TOKEN = '{variable}';
const VARIABLE_NAME = /^[A-Z_][A-Z0-9_]*$/;
const ANONYMOUS_VARIABLE = 'A variable';
const BILLING_PATH = '/app/settings/billing';
const DOWNLOAD_URL = 'https://www.feega.app/download';
const BACKOFF_BASE_MS = 2000;
const BACKOFF_MAX_MS = 30_000;

const BOOT_POLL_MS = 1500;
const STEADY_POLL_MS = 4000;

const STAGE_MESSAGE: Record<string, string> = {
  creating: 'creating the sandbox',
  installing: 'fetching the repository',
  starting: 'installing and starting'
};

export const pollMsOf = (state: string | null): number => (state && state in STAGE_MESSAGE ? BOOT_POLL_MS : STEADY_POLL_MS);
const STARTING_APP = 'starting the app';
const EDITOR_PHASE = 'opening the editor';
const OPENING_MESSAGE = 'creating the sandbox';
const SERVING: ReadonlySet<string> = new Set(['running', 'warning']);

type Entry = { message: string; action: Action };

const blocked = (message: string, action: Action = Action.None): Entry => ({ message, action });

const BY_ERROR: Record<string, Entry> = {
  github_not_connected: blocked('Connect GitHub to open this project', Action.ConnectGithub),
  view_only: blocked('You are not a member of this project. Ask its team for edit access.', Action.Dashboard),
  project_not_found: blocked('This project does not exist or you cannot see it.', Action.Dashboard),
  invalid_project: blocked('This project link is not valid.', Action.Dashboard),
  project_has_no_repo: blocked('This project has no repository to open.', Action.Dashboard),
  sandbox_not_configured: blocked('Feega Cloud sandboxes are not set up yet.')
};

const BY_REFUSAL: Record<string, Entry> = {
  needs_plan: blocked('Cloud sandboxes run your app in the browser from any device, part of Feega Cloud.', Action.Upgrade),
  not_allowed: blocked('Feega Cloud is not enabled for your team.'),
  killed: blocked('Sandboxes are switched off by Feega right now.'),
  unconfigured: blocked('Feega Cloud sandboxes are not set up yet, so none can start.'),
  cap_daily: blocked('Your team reached its daily sandbox limit. Try again tomorrow.'),
  cap_monthly: blocked('Your team reached its monthly sandbox limit.'),
  email_unconfirmed: blocked('Confirm your email to open a sandbox.'),
  account_too_new: blocked('Sandboxes open 24 hours after sign-up, or right away on Feega Cloud.'),
  paused_review: blocked('Sandboxes are paused for your account while we review its use.'),
  limit_concurrent: blocked('You have reached the number of sandboxes that can run at once. Stop one first.'),
  limit_daily: blocked('You used your sandbox hours for today. Try again later.'),
  env_key_missing: blocked("Environment variables can't be decrypted right now. We're on it."),
  env_unreadable: blocked(`${VARIABLE_TOKEN} is unreadable. Replace it in Environment variables.`, Action.EnvVars)
};

const unknownRefusal = (why: string): Entry => blocked(`Not available right now (${why.replace('_', ' ')}).`);
const UNKNOWN_CLIENT_ERROR = blocked('This request was refused.', Action.Dashboard);
const TRANSIENT: Entry = { message: 'Something went wrong', action: Action.Retry };

const asleep = (member: boolean): View => (member ? { phase: Phase.Asleep, message: 'Paused to save resources. Wake it to keep editing.', action: Action.Wake } : { phase: Phase.Asleep, message: HOST_OFFLINE, action: Action.None });

export function viewOf({ state, warnInMs, member, opening, failure, app = null, sid = null }: ViewInput): View {
  if (state !== null && state in STAGE_MESSAGE) {
    return { phase: Phase.Opening, message: STAGE_MESSAGE[state], action: Action.None };
  }
  if (opening) {
    return { phase: Phase.Opening, message: OPENING_MESSAGE, action: Action.None };
  }
  if (state === 'failed') {
    return { phase: Phase.Failed, message: failure ? failureText(failure) : 'The sandbox could not start.', action: member ? Action.Retry : Action.None };
  }
  if (state !== null && SERVING.has(state) && warnInMs !== null) {
    return { phase: Phase.Warning, message: `Stops in ${Math.ceil(warnInMs / MS_PER_SECOND)} s`, action: member ? Action.Stay : Action.None };
  }
  if (state !== null && SERVING.has(state) && app?.state === 'starting') {
    return { phase: Phase.Opening, message: STARTING_APP, action: Action.None };
  }
  if (state !== null && SERVING.has(state) && app?.state === 'down') {
    const apps = member ? (app.apps ?? []) : [];

    return { phase: Phase.NoApp, message: apps.length ? `This repository holds ${apps.length} apps. Pick the one to open.` : (appNotice(app) ?? ''), action: Action.OpenEditor, ...(sid && { href: `/s/${sid}` }), ...(apps.length && { apps }) };
  }
  if (state !== null && SERVING.has(state)) {
    return { phase: Phase.Ready, message: LIVE, action: Action.OpenEditor };
  }

  return asleep(member);
}

function blockedView(entry: Entry, projectId: string, detail = ''): View {
  const hrefOf: Partial<Record<Action, string>> = {
    [Action.ConnectGithub]: `${GITHUB_CONNECT_ENDPOINT}?next=${encodeURIComponent(sandboxPathOf(projectId))}`,
    [Action.Dashboard]: DASHBOARD_PATH,
    [Action.EnvVars]: envPathOf(projectId),
    [Action.Upgrade]: BILLING_PATH
  };
  const variable = VARIABLE_NAME.test(detail) ? `Variable ${detail}` : ANONYMOUS_VARIABLE;

  return { phase: Phase.Blocked, message: entry.message.replace(VARIABLE_TOKEN, variable), action: entry.action, href: hrefOf[entry.action] };
}

function errorIdOf(body: Record<string, unknown>): string | undefined {
  const candidate = body.errorId;

  return typeof candidate === 'string' && ERROR_ID.test(candidate) ? candidate : undefined;
}

type Named = { id: string; name: string };

const namedOf = (value: unknown): Named | null => {
  const { id, name } = (value ?? {}) as Partial<Named>;

  return typeof id === 'string' && typeof name === 'string' ? { id, name } : null;
};

function swapView(rival: Named, openName: string): View {
  return { phase: Phase.Blocked, message: `${rival.name} is running with other people in it.`, action: Action.Swap, swap: { projectId: rival.id, label: `Stop ${rival.name} and open ${openName}` } };
}

export function noticeOf(body: Record<string, unknown>, openName: string): string | null {
  const paused = namedOf(body.paused);

  return paused ? `${paused.name} was paused to open ${openName}` : null;
}

export function problemOf(reply: Reply | null, projectId: string, openName = ''): View | null {
  if (reply === null) {
    return { phase: Phase.Failed, ...TRANSIENT };
  }

  const { status, body } = reply;
  if (body.outcome === REFUSED) {
    const why = String(body.why);
    const rival = namedOf(body.rival);
    if (why === 'limit_concurrent' && rival) {
      return swapView(rival, openName);
    }

    return blockedView(BY_REFUSAL[why] ?? unknownRefusal(why), projectId, typeof body.detail === 'string' ? body.detail : '');
  }

  const known = typeof body.error === 'string' ? BY_ERROR[body.error] : undefined;
  if (known) {
    return blockedView(known, projectId);
  }
  if (status >= SERVER_ERROR_FROM) {
    return { phase: Phase.Failed, ...TRANSIENT, errorId: errorIdOf(body) };
  }
  if (status >= CLIENT_ERROR_FROM) {
    return blockedView(UNKNOWN_CLIENT_ERROR, projectId);
  }

  return null;
}

export const backoffMs = (failures: number): number => Math.min(BACKOFF_BASE_MS * 2 ** failures, BACKOFF_MAX_MS);

export type Boot = { phase: string; problem: Problem | null };

const FAILED_PHASE = 'failed';
const GITHUB_LABEL = 'Connect GitHub';
const ENV_LABEL = 'Environment variables';
const CHOOSE_TITLE = 'Choose an app';
const EDITOR_LABEL = 'Open the editor anyway';

const TITLE_OF: Partial<Record<Phase, string>> = {
  [Phase.NoApp]: 'The app is not running',
  [Phase.Failed]: 'Could not start',
  [Phase.Blocked]: 'Cannot open',
  [Phase.Asleep]: 'Paused'
};

const RETRY_LABEL: Partial<Record<Action, string>> = { [Action.Retry]: 'Retry', [Action.Wake]: 'Wake' };

function actionOf(view: View, waitMs: number): Problem['action'] {
  if (view.action === Action.OpenEditor && view.href) {
    return { kind: ProblemKind.Link, label: EDITOR_LABEL, href: view.href };
  }

  if (view.action === Action.ConnectGithub && view.href) {
    return { kind: ProblemKind.Link, label: GITHUB_LABEL, href: view.href };
  }

  if (view.action === Action.EnvVars && view.href) {
    return { kind: ProblemKind.Link, label: ENV_LABEL, href: view.href };
  }

  if (view.action === Action.Swap && view.swap) {
    return { kind: ProblemKind.Retry, label: view.swap.label, disabled: false };
  }

  const label = RETRY_LABEL[view.action];
  if (!label) {
    return null;
  }

  const waiting = view.action === Action.Retry && waitMs > 0;

  return { kind: ProblemKind.Retry, label: waiting ? `Retry in ${Math.ceil(waitMs / MS_PER_SECOND)} s` : label, disabled: waiting };
}

const UPGRADE_TITLE = 'Open any GitHub repo instantly, no computer needed';

export function bootOf(view: View, waitMs: number): Boot | null {
  if (view.phase === Phase.Ready) {
    return { phase: EDITOR_PHASE, problem: null };
  }
  if (view.phase === Phase.Opening) {
    return { phase: view.message, problem: null };
  }

  if (view.action === Action.Upgrade && view.href) {
    return { phase: FAILED_PHASE, problem: { title: UPGRADE_TITLE, cause: view.message, action: null, offer: { upgradeHref: view.href, computerHref: DOWNLOAD_URL } } };
  }

  const title = view.apps?.length ? CHOOSE_TITLE : TITLE_OF[view.phase];
  if (!title) {
    return null;
  }

  return { phase: FAILED_PHASE, problem: { title, cause: view.message, errorId: view.errorId, action: actionOf(view, waitMs), ...(view.apps?.length && { choices: view.apps }) } };
}

export type EnterInput = { view: View; sid: string | null; replace: (href: string) => void };

export function enterEditor({ view, sid, replace }: EnterInput): boolean {
  if (view.phase !== Phase.Ready || !sid) {
    return false;
  }

  replace(`/s/${sid}`);

  return true;
}
