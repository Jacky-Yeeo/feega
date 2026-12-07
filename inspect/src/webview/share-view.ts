import type { VisitorRole } from '../../../packages/share-protocol/src/frame';
import type { ShareVisibility } from '../host/share-port';
import { AccountState, ShareState, ToView, type ViewMessage } from '../messages';

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;

export function expiryLabel(expiresAt: string | undefined, now: number = Date.now()): string {
  const end = expiresAt ? Date.parse(expiresAt) : NaN;
  if (Number.isNaN(end)) {
    return '';
  }
  const minutes = Math.round((end - now) / MINUTE_MS);
  if (minutes <= 0) {
    return 'now';
  }
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  if (hours === 0) {
    return `in ${rest} min`;
  }
  return rest === 0 ? `in ${hours} h` : `in ${hours} h ${rest} min`;
}

export const LIVE_LINK_NAME = 'Live link';

export const LIVE_LINK_EXPLAINER = 'Your app runs on your computer. Others see and edit it live while your editor is open. Works with every app Feega supports.';

export const ORG_NEEDS_PLAN = 'Needs Feega Cloud';

export const UPGRADE_TITLE = 'Live share is part of Feega Cloud';

export const UPGRADE_BODY = 'Live links and real-time collaboration need an editor seat. Viewers are always free.';

export const UPGRADE_LABEL = 'Upgrade';

export const roleLabel = (role: string) => (role === 'editor' ? 'Editor' : 'Viewer');

export const otherRole = (role: VisitorRole): VisitorRole => (role === 'editor' ? 'viewer' : 'editor');

export const roleToggleLabel = (role: VisitorRole) => `Make ${otherRole(role)}`;

const VISIBILITY_LABEL: Record<ShareVisibility, string> = { link: 'Anyone with the link', org: 'Only collaborators' };

const OPENED_BY: Record<ShareVisibility, string> = {
  link: 'Anyone with the link can open it. Members of your team who sign in can edit. Everyone else can only view until you make them an editor.',
  org: 'Only members of your team can open it, after signing in to Feega.'
};

export const visibilityLabel = (visibility: ShareVisibility) => VISIBILITY_LABEL[visibility];

export const openedBy = (visibility: ShareVisibility) => OPENED_BY[visibility];

type ShareView = Extract<ViewMessage, { kind: ToView.Share }>;

export enum PopoverState {
  Unavailable = 'unavailable',
  SignedOut = 'signed-out',
  Offline = 'offline',
  Starting = 'starting',
  Upgrade = 'upgrade',
  Live = 'live'
}

export enum SignInLabel {
  Idle = 'Sign in to Feega',
  Waiting = 'Waiting for the browser…'
}

type Reachable = Exclude<PopoverState, PopoverState.SignedOut>;

export type PopoverView = { state: Reachable } | { state: PopoverState.SignedOut; action: SignInLabel };

const BY_SHARE_STATE: Record<ShareState, Reachable> = {
  [ShareState.Idle]: PopoverState.Offline,
  [ShareState.Starting]: PopoverState.Starting,
  [ShareState.Live]: PopoverState.Live
};

const SIGN_IN_LABEL: Record<AccountState, SignInLabel> = {
  [AccountState.SignedOut]: SignInLabel.Idle,
  [AccountState.Cancelled]: SignInLabel.Idle,
  [AccountState.Waiting]: SignInLabel.Waiting,
  [AccountState.SignedIn]: SignInLabel.Idle
};

export function popoverOf(share: ShareView | null, account: AccountState): PopoverView {
  if (!share?.available) {
    return { state: PopoverState.Unavailable };
  }
  if (share.state === ShareState.Live) {
    return { state: PopoverState.Live };
  }
  if (account === AccountState.SignedIn) {
    return { state: share.state === ShareState.Idle && !share.linkSharing ? PopoverState.Upgrade : BY_SHARE_STATE[share.state] };
  }

  return { state: PopoverState.SignedOut, action: SIGN_IN_LABEL[account] };
}

export enum Head {
  Plain = 'plain',
  Pitch = 'pitch',
  Link = 'link'
}

export const PITCH = { title: 'Design together, live', line: 'Send a link. Your team edits your running app with you, from any device, no deploy.' };

const HEAD: Record<PopoverState, Head> = {
  [PopoverState.Unavailable]: Head.Plain,
  [PopoverState.SignedOut]: Head.Pitch,
  [PopoverState.Offline]: Head.Pitch,
  [PopoverState.Starting]: Head.Pitch,
  [PopoverState.Upgrade]: Head.Pitch,
  [PopoverState.Live]: Head.Link
};

const PITCH_BY_STATE: Partial<Record<PopoverState, { title: string; line: string }>> = {
  [PopoverState.Upgrade]: { title: UPGRADE_TITLE, line: UPGRADE_BODY }
};

const CTA: Record<PopoverState, string | null> = {
  [PopoverState.Unavailable]: null,
  [PopoverState.SignedOut]: 'Sign in to share →',
  [PopoverState.Offline]: 'Share live link',
  [PopoverState.Starting]: 'Starting…',
  [PopoverState.Upgrade]: `${UPGRADE_LABEL} →`,
  [PopoverState.Live]: null
};

export const headOf = (state: PopoverState): Head => HEAD[state];

export const pitchOf = (state: PopoverState) => PITCH_BY_STATE[state] ?? PITCH;

export function ctaOf(view: PopoverView): string | null {
  if (view.state === PopoverState.SignedOut && view.action === SignInLabel.Waiting) {
    return SignInLabel.Waiting;
  }

  return CTA[view.state];
}

export const statusOf = (share: ShareView | null): 'Live' | 'Offline' => (share?.state === ShareState.Live ? 'Live' : 'Offline');

export enum CopyState {
  Idle = 'idle',
  Copied = 'copied'
}

export const COPIED_HOLD_MS = 1500;

export function copyFlash(onstate: (state: CopyState) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    fire() {
      clearTimeout(timer);
      onstate(CopyState.Copied);
      timer = setTimeout(() => onstate(CopyState.Idle), COPIED_HOLD_MS);
    },
    stop: () => clearTimeout(timer)
  };
}
