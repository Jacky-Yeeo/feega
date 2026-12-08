import { isMediaTag } from '../host/content/editability';
import type { Source } from '../messages';
import { PublishStatus, Review, type ContentState, type FieldView } from '../host/content/content-state';
import { ChangeKind, type Decision, type PublishPolicy } from '../host/content/publish-policy';

export const TEAM_POLL_MS = 4000;

export enum SendState {
  Nothing = 'nothing',
  Ready = 'ready',
  Sent = 'sent'
}

export enum SavedMark {
  None = 'none',
  Saved = 'saved',
  Refused = 'refused'
}

export type FieldGroup = { name: string; fields: FieldView[] };

export type Outcome = { ok: true } | { ok: false; reason: string };

export function groupsOf(fields: FieldView[]): FieldGroup[] {
  const groups = new Map<string, FieldView[]>();
  fields.forEach((f) => groups.set(f.group, [...(groups.get(f.group) ?? []), f]));

  return [...groups].map(([name, grouped]) => ({ name, fields: grouped }));
}

export const fieldsAt = (fields: FieldView[], source: string) => fields.filter((f) => f.at === source);

export function sendState({ changed, review }: ContentState): SendState {
  if (!changed.length) {
    return SendState.Nothing;
  }
  return review === Review.Sent ? SendState.Sent : SendState.Ready;
}

export const savedMark = (outcome: Outcome | undefined): SavedMark => (!outcome ? SavedMark.None : outcome.ok ? SavedMark.Saved : SavedMark.Refused);

const POSITION = /^(.*):(\d+):(\d+)$/;

export function sourceOf(text: string): Source {
  const [, file, line, col] = text.match(POSITION)!;

  return { file, line: Number(line), col: Number(col) };
}

export const AREA_SLOT = 'area:';

export const hoverTip = (tag: string) => (isMediaTag(tag) ? 'Click to replace' : 'Click to edit');

export const STATUS_LABEL: Record<PublishStatus, string> = {
  [PublishStatus.Published]: 'Published',
  [PublishStatus.Waiting]: 'Waiting for approval',
  [PublishStatus.Reverted]: 'Reverted'
};

export type Notice = { title: string; detail: string | null };

const KNOWN_HOST_WAIT = 'Your site updates in a minute or two';
const NOT_PUSHED = 'It goes live once the project is pushed';

export function liveNotice({ entries, site, remote }: Pick<ContentState, 'entries' | 'site' | 'remote'>): Notice | null {
  if (!entries.some((e) => e.status === PublishStatus.Published)) {
    return null;
  }
  if (!remote) {
    return { title: 'Saved', detail: NOT_PUSHED };
  }

  return { title: 'Live', detail: site ? KNOWN_HOST_WAIT : null };
}

export function afterSend({ entries }: Pick<ContentState, 'entries'>): string {
  const live = entries.some((e) => e.status === PublishStatus.Published);
  const waits = entries.some((e) => e.status === PublishStatus.Waiting);
  if (live && waits) {
    return 'Published. The rest waits for your agency.';
  }

  return live ? 'Published.' : 'Your agency will check it before it goes live.';
}

type Words = { label: string; hint: string };

const KIND_WORDS: Record<ChangeKind, Words> = {
  [ChangeKind.Text]: { label: 'Text', hint: 'Headlines, paragraphs and prices' },
  [ChangeKind.Link]: { label: 'Links', hint: 'Where a button or link goes' },
  [ChangeKind.Image]: { label: 'Images', hint: 'A new picture on the page' },
  [ChangeKind.DataWrite]: { label: 'Data', hint: 'Rows edited in a data view' },
  [ChangeKind.NewBlock]: { label: 'New sections', hint: 'Adding a block to a page' }
};

export type PolicyRow = Words & { kind: ChangeKind; decision: Decision };

export const policyRows = (policy: PublishPolicy): PolicyRow[] => (Object.keys(KIND_WORDS) as ChangeKind[]).map((kind) => ({ kind, decision: policy[kind], ...KIND_WORDS[kind] }));
