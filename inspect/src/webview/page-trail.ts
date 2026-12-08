import { PublishStatus, type ChangedField, type ContentState } from '../host/content/content-state';
import { DRAFT, PageStatus, pageStatuses } from '../host/content/page-status';

export enum HistoryStatus {
  Draft = 'draft',
  Waiting = 'waiting',
  Published = 'published',
  Reverted = 'reverted'
}

export const HISTORY_LABEL: Record<HistoryStatus, string> = {
  [HistoryStatus.Draft]: 'Draft',
  [HistoryStatus.Waiting]: 'Waiting for approval',
  [HistoryStatus.Published]: 'Published',
  [HistoryStatus.Reverted]: 'Reverted'
};

const STAGE_OF: Record<PublishStatus, HistoryStatus> = {
  [PublishStatus.Waiting]: HistoryStatus.Waiting,
  [PublishStatus.Published]: HistoryStatus.Published,
  [PublishStatus.Reverted]: HistoryStatus.Reverted
};

const UNRECORDED_AUTHOR = 'Edited in code';

export type HistoryRow = { key: string; fieldId: string; label: string; group: string; file: string; by: string; time: number; was: string; now: string; status: HistoryStatus };

export type Trail = { by: string; time: number; status: HistoryStatus };

export function pageDots(content: ContentState, routeOf: (file: string) => string | null): Record<string, PageStatus> {
  const touches = [...content.changed.map((c) => ({ file: c.file, touch: DRAFT as typeof DRAFT })), ...content.entries.flatMap((e) => e.fields.map((f) => ({ file: f.file, touch: e.status })))];
  const byFile = pageStatuses(touches);

  return Object.fromEntries(Object.entries(byFile).flatMap(([file, status]) => (routeOf(file) === null ? [] : [[routeOf(file)!, status]])));
}

const rowOf = (key: string, c: ChangedField, by: string | undefined, time: number | undefined, status: HistoryStatus): HistoryRow => ({ key, fieldId: c.id, label: c.label, group: c.group, file: c.file, by: by ?? UNRECORDED_AUTHOR, time: time ?? 0, was: c.was, now: c.now, status });

export function historyRows(content: ContentState, onPage: (file: string) => boolean): HistoryRow[] {
  const drafts = content.changed.map((c) => rowOf(`draft:${c.id}`, c, c.by, c.time, HistoryStatus.Draft));
  const sent = content.entries.flatMap((e) => e.fields.map((f) => rowOf(`${e.id}:${f.id}`, f, e.by, e.time, STAGE_OF[e.status])));

  return [...drafts, ...sent].filter((row) => onPage(row.file)).sort((a, b) => b.time - a.time);
}

export function trailOf(content: ContentState, fieldId: string): Trail | null {
  const [latest] = historyRows(content, () => true).filter((row) => row.fieldId === fieldId);

  return latest ? { by: latest.by, time: latest.time, status: latest.status } : null;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const JUST_NOW_MS = MINUTE_MS;

export function agoOf(time: number, now: number): string {
  const age = now - time;
  if (time === 0) {
    return '';
  }
  if (age < JUST_NOW_MS) {
    return 'just now';
  }

  return age < HOUR_MS ? `${Math.floor(age / MINUTE_MS)} min ago` : age < DAY_MS ? `${Math.floor(age / HOUR_MS)} h ago` : `${Math.floor(age / DAY_MS)} d ago`;
}
