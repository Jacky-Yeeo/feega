import { CloudAction, CloudSignIn, type CloudState } from '../messages';
import type { VisitorRole } from '../../../packages/share-protocol/src/frame';

export type CloudRow = { action: CloudAction; label: string };

type Entry = { action: CloudAction; label: (state: CloudState) => string; shown: (state: CloudState) => boolean };

export const CLOUD_STARTING: CloudState = { signIn: CloudSignIn.Unavailable, ready: false };

const ENV_PAGE = 'https://oh.feega.app/app/env';
const CONNECT = 'Connect GitHub';
const JOIN = 'Connect GitHub to join this session';

const onGithub = (s: CloudState) => !s.draft;

const CLOUD_ENTRIES: Entry[] = [
  { action: CloudAction.SaveToGithub, label: () => 'Save to GitHub', shown: (s) => s.ready && Boolean(s.draft) },
  { action: CloudAction.ConnectGithub, label: (s) => (s.refused ? JOIN : CONNECT), shown: (s) => s.signIn === CloudSignIn.SignedOut && onGithub(s) },
  { action: CloudAction.LocalAgent, label: () => 'Use with local agent', shown: (s) => s.ready && onGithub(s) },
  { action: CloudAction.DownloadPatch, label: () => 'Download patch', shown: (s) => s.ready },
  { action: CloudAction.OpenPullRequest, label: () => 'Open pull request', shown: (s) => s.ready && s.signIn === CloudSignIn.SignedIn && onGithub(s) },
  { action: CloudAction.ViewPullRequest, label: () => 'View pull request', shown: (s) => s.pullRequest !== undefined },
  { action: CloudAction.DisconnectGithub, label: () => 'Disconnect GitHub', shown: (s) => s.signIn === CloudSignIn.SignedIn },
  { action: CloudAction.RebootVm, label: () => 'Reboot VM', shown: (s) => s.ready },
  { action: CloudAction.EnvVars, label: () => 'Environment variables', shown: (s) => s.envProject !== undefined },
  { action: CloudAction.Projects, label: () => 'Back to projects', shown: (s) => !s.standalone }
];

export const cloudRowsOf = (state: CloudState): CloudRow[] => CLOUD_ENTRIES.filter((entry) => entry.shown(state)).map(({ action, label }) => ({ action, label: label(state) }));

export const refusalHintOf = (state: CloudState) => (cloudRowsOf(state).some((row) => row.action === CloudAction.ConnectGithub) ? undefined : state.refused);

export const envPageUrlOf = (project: string): string => `${ENV_PAGE}/${project}`;

export function sandboxCloudOf({ cloudProject, visitorRole }: { cloudProject: string | undefined; visitorRole: VisitorRole | undefined }): CloudState | null {
  if (!cloudProject || visitorRole === 'viewer') {
    return null;
  }

  return { signIn: CloudSignIn.Unavailable, ready: false, envProject: cloudProject, standalone: true };
}
