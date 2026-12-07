import { isMediaTag } from '../host/content/editability';
import type { Source } from '../messages';
import { Review, type ContentState, type FieldView } from '../host/content/content-state';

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
