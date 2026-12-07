import type { AppChoice } from '../../../../packages/share-protocol/src/apps';
import type { Refusal } from './account';

export enum BootView {
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed',
  Exited = 'exited',
  Crashed = 'crashed'
}

export enum Screen {
  Picker = 'picker',
  Branch = 'branch',
  Boot = 'boot'
}

export const PHASE_EVENT = 'feega-phase';
export const ACCESS_EVENT = 'feega-access';
export const OPENING_EVENT = 'feega-opening';

const VIEW_OF_PHASE: Record<string, BootView> = {
  ready: BootView.Ready,
  failed: BootView.Failed,
  exited: BootView.Exited,
  crashed: BootView.Crashed
};

export const bootViewOf = (phase: string) => VIEW_OF_PHASE[phase] ?? BootView.Starting;

export enum ProblemKind {
  Link = 'link',
  Retry = 'retry'
}

export type ProblemAction = { kind: ProblemKind.Link; label: string; href: string } | { kind: ProblemKind.Retry; label: string; disabled: boolean };

export type Offer = { upgradeHref: string; computerHref: string };

export type Problem = { title: string; cause: string; errorId?: string; action: ProblemAction | null; choices?: AppChoice[]; offer?: Offer };

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export function elapsedOf(ms: number): string {
  const seconds = Math.floor(ms / MS_PER_SECOND);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);

  return minutes > 0 ? `${minutes} min ${seconds % SECONDS_PER_MINUTE} s` : `${seconds} s`;
}

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

const REFUSAL_OF_STATUS: Record<number, (text: string, connectUrl: string) => Refusal> = {
  [HTTP_UNAUTHORIZED]: (text, connectUrl) => ({ error: text, connectUrl }),
  [HTTP_FORBIDDEN]: (text) => JSON.parse(text)
};

export const refusalOf = (status: number, text: string, connectUrl: string): Refusal | null => REFUSAL_OF_STATUS[status]?.(text, connectUrl) ?? null;
