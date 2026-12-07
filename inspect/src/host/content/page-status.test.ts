import { describe, expect, it } from 'vitest';
import { PublishStatus } from './content-state';
import { DRAFT, PageStatus, pageStatuses } from './page-status';

describe('pageStatuses', () => {
  it('leaves a page nobody touched without a status', () => {
    expect(pageStatuses([])).toEqual({});
  });

  it('shows draft while anything on the page is unsent or waiting', () => {
    expect(pageStatuses([{ file: 'index.html', touch: DRAFT }])).toEqual({ 'index.html': PageStatus.Draft });
    expect(pageStatuses([{ file: 'index.html', touch: PublishStatus.Waiting }])).toEqual({ 'index.html': PageStatus.Draft });
  });

  it('shows published when every change on the page is live', () => {
    expect(pageStatuses([{ file: 'index.html', touch: PublishStatus.Published }])).toEqual({ 'index.html': PageStatus.Published });
  });

  it('keeps draft when a page has both live and waiting changes', () => {
    const touches = [{ file: 'index.html', touch: PublishStatus.Published }, { file: 'index.html', touch: PublishStatus.Waiting }];

    expect(pageStatuses(touches)).toEqual({ 'index.html': PageStatus.Draft });
  });

  it('treats a reverted change as untouched', () => {
    expect(pageStatuses([{ file: 'index.html', touch: PublishStatus.Reverted }])).toEqual({});
  });

  it('keeps pages apart', () => {
    const touches = [{ file: 'index.html', touch: PublishStatus.Published }, { file: 'about.html', touch: DRAFT }];

    expect(pageStatuses(touches)).toEqual({ 'index.html': PageStatus.Published, 'about.html': PageStatus.Draft });
  });
});
