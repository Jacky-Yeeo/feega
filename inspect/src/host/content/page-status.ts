import { PublishStatus } from './content-state';

export enum PageStatus {
  Draft = 'draft',
  Published = 'published'
}

export const DRAFT = 'draft';

export type Touch = typeof DRAFT | PublishStatus;

const STATUS_OF: Record<Touch, PageStatus | null> = {
  [DRAFT]: PageStatus.Draft,
  [PublishStatus.Waiting]: PageStatus.Draft,
  [PublishStatus.Published]: PageStatus.Published,
  [PublishStatus.Reverted]: null
};

const STRONGEST_FIRST = [PageStatus.Draft, PageStatus.Published];

export function pageStatuses(touches: { file: string; touch: Touch }[]): Record<string, PageStatus> {
  const found = new Map<string, Set<PageStatus>>();
  for (const { file, touch } of touches) {
    const status = STATUS_OF[touch];
    status && found.set(file, (found.get(file) ?? new Set()).add(status));
  }

  return Object.fromEntries([...found].map(([file, statuses]) => [file, STRONGEST_FIRST.find((s) => statuses.has(s))!]));
}
