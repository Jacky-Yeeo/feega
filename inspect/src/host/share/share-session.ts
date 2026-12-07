import { basename } from 'node:path';
import { HOST_PEER, type Point, type Present, type VisitorRole } from '../../../../packages/share-protocol/src/frame';
import { viewOf, type ViewState } from '../../../../packages/share-protocol/src/view';
import { ShareState, ToView, type Source, type ViewMessage } from '../../messages';
import { CLOUD_BASE, CloudError, CloudFailure } from '../cloud-api';
import type { ShareVisibility } from '../share-port';
import { Stored, type Platform } from '../platform';
import { Ended } from './client';
import type { HostAnswers } from './host-answers';
import { SHARES_WHEN, type AppState } from './page-answers';

export enum SignedIn {
  Yes = 'yes',
  No = 'no'
}

type ShareView = Extract<ViewMessage, { kind: ToView.Share }>;

export type ShareSessionDeps = {
  platform: Pick<Platform, 'share' | 'stored' | 'store'>;
  workspace: string;
  appUrl: () => string | null;
  projectId?: () => string | null;
  repo?: () => Promise<string | null>;
  appState: (url: string) => Promise<AppState>;
  upgradeShown?: () => void;
  signIn?: () => Promise<SignedIn>;
  hostAnswers?: HostAnswers;
  post: (message: ViewMessage) => unknown;
};

const ENDED_TEXT: Record<Ended, string> = {
  [Ended.Idle]: 'The session closed after 30 minutes with nobody in it',
  [Ended.Expired]: 'The session reached its time limit',
  [Ended.Replaced]: 'Another Feega took over this session',
  [Ended.Closed]: 'The connection to the relay was lost'
};

const FAILURE_TEXT: Record<CloudFailure, string | null> = {
  [CloudFailure.PlanRequired]: null,
  [CloudFailure.SeatsRequired]: null,
    [CloudFailure.SeatsExhausted]: 'All editor seats are in use. Add seats in your Feega plan.',
  [CloudFailure.TeamRequired]: 'Sharing with collaborators only needs a Feega Cloud team. Share by link, or subscribe.',
  [CloudFailure.NotSignedIn]: null,
  [CloudFailure.Http]: null
};

const NEEDS_UPGRADE: Record<CloudFailure, boolean> = {
  [CloudFailure.PlanRequired]: true,
  [CloudFailure.SeatsRequired]: true,
  [CloudFailure.SeatsExhausted]: false,
  [CloudFailure.TeamRequired]: false,
  [CloudFailure.NotSignedIn]: false,
  [CloudFailure.Http]: false
};

const SIGNS_IN: Record<CloudFailure, boolean> = {
  [CloudFailure.PlanRequired]: false,
  [CloudFailure.SeatsRequired]: false,
  [CloudFailure.SeatsExhausted]: false,
  [CloudFailure.TeamRequired]: false,
  [CloudFailure.NotSignedIn]: true,
  [CloudFailure.Http]: false
};

const TEAM_PATH = '/app/team';
const BILLING_PATH = '/app/settings/billing';
const DEFAULT_VISIBILITY: ShareVisibility = 'link';

const NO_EDITOR = 'The editor is not running';

const NO_APP = 'The app does not answer. Check its dev server, then share again.';

const needsUpgrade = (failure: unknown): boolean => failure instanceof CloudError && NEEDS_UPGRADE[failure.failure];

const needsSignIn = (failure: unknown): boolean => failure instanceof CloudError && SIGNS_IN[failure.failure];

const reasonOf = (failure: unknown): string | undefined => {
  if (needsSignIn(failure)) {
    return undefined;
  }

  const known = failure instanceof CloudError ? FAILURE_TEXT[failure.failure] : null;
  return known ?? (failure as Error).message;
};

export function shareSession({ platform, workspace, appUrl, projectId, repo, appState, upgradeShown, signIn, hostAnswers, post }: ShareSessionDeps) {
  const port = platform.share;
  let state = ShareState.Idle;
  let name = basename(workspace);
  let visibility: ShareVisibility = DEFAULT_VISIBILITY;
  let orgSharing = false;
  let linkSharing = true;
  let live: { id: string; url: string; expiresAt: string } | null = null;
  let visitors: Present[] = [];
  let error: string | undefined;
  let hostSignal: { selection?: string; cursor?: Point; view?: ViewState } = {};
  const control = port?.control({
    answers: hostAnswers,
    onPresence: (present) => ((visitors = present), show(), showPeers()),
    onAgents: (agents) => void post({ kind: ToView.AgentPresence, agents }),
    onEnded: (why) => ((state = ShareState.Idle), (live = null), (visitors = []), (visibility = DEFAULT_VISIBILITY), (error = ENDED_TEXT[why]), show())
  });

  const view = (): ShareView => ({
    kind: ToView.Share,
    state,
    available: Boolean(port),
    name,
    visibility,
    orgSharing,
    linkSharing,
    teamUrl: `${CLOUD_BASE}${TEAM_PATH}`,
    upgradeUrl: `${CLOUD_BASE}${BILLING_PATH}`,
    url: live?.url,
    expiresAt: live?.expiresAt,
    visitors,
    notice: !platform.stored<boolean>(Stored.ShareNotice),
    error
  });

  const hostPeer = (): Present[] => (hostSignal.selection || hostSignal.cursor || hostSignal.view ? [{ userId: HOST_PEER, name: 'Host', role: 'editor', ...hostSignal }] : []);

  const showPeers = async () => void (state === ShareState.Live && (await post({ kind: ToView.Peers, peers: [...visitors, ...hostPeer()] })));

  const hostSelected = (at: Source | null) => ((hostSignal = { ...hostSignal, selection: at ? `${at.file}:${at.line}:${at.col}` : undefined }), showPeers());

  const hostPointed = (at: Point | null) => ((hostSignal = { ...hostSignal, cursor: at ?? undefined }), showPeers());

  const hostViewed = (at: unknown) => ((hostSignal = { ...hostSignal, view: viewOf(at) ?? undefined }), showPeers());

  const UNKNOWN_PLAN = { shareLink: true, shareOrg: false };

  const readPlan = async () => (await control?.plan().catch(() => UNKNOWN_PLAN)) ?? UNKNOWN_PLAN;

  const allowLink = (allowed: boolean) => {
    if (allowed === linkSharing) {
      return;
    }
    linkSharing = allowed;
    if (!allowed) {
      upgradeShown?.();
    }
  };

  const show = async () => {
    await post(view());
    if (state !== ShareState.Idle) {
      return;
    }
    const plan = await readPlan();
    if (plan.shareOrg !== orgSharing || plan.shareLink !== linkSharing) {
      orgSharing = plan.shareOrg;
      allowLink(plan.shareLink);
      await post(view());
    }
  };

  async function start(projectName: string, chosen: ShareVisibility = DEFAULT_VISIBILITY) {
    if (!port || !control || state !== ShareState.Idle) {
      return;
    }
    name = projectName;
    visibility = chosen;
    error = undefined;
    state = ShareState.Starting;
    await show();
    const editorUrl = await port.editorUrl();
    try {
      if (!editorUrl) {
        throw new Error(NO_EDITOR);
      }
      const app = appUrl();
      if (app && !SHARES_WHEN[await appState(app)]) {
        throw new Error(NO_APP);
      }
      const repoName = projectId?.() ? await repo?.() : null;
      live = await control.start({ dir: workspace, projectName, editorUrl, appUrl: app ?? undefined, visibility, teamProjectId: projectId?.() ?? undefined, ...(repoName && { repo: repoName }) });
      state = ShareState.Live;
      await platform.store(Stored.ShareNotice, true);
    } catch (failure) {
      state = ShareState.Idle;
      if (needsUpgrade(failure)) {
        allowLink(false);
      } else {
        error = reasonOf(failure);
      }

      if (needsSignIn(failure) && signIn && (await signIn()) === SignedIn.Yes) {
        return start(projectName, chosen);
      }
    }
    await show();
  }

  async function stop() {
    if (!control || !live) {
      return;
    }
    const { id } = live;
    live = null;
    visitors = [];
    visibility = DEFAULT_VISIBILITY;
    state = ShareState.Idle;
    await show();
    await control.stop(id).catch((failure: Error) => ((error = failure.message), show()));
  }

  async function setRole(userId: string, role: VisitorRole) {
    if (!control || !live) {
      return;
    }
    error = undefined;
    await control.setRole(live.id, userId, role).catch((failure: unknown) => (error = reasonOf(failure)));
    await show();
  }

  return { show, start, outcome: () => (state === ShareState.Live ? { live: true as const } : { live: false as const, reason: error ?? 'not live' }), stop, setRole, hostSelected, hostPointed, hostViewed, kick: (userId: string) => live && control?.kick(live.id, userId) };
}
