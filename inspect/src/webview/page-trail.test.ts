import { describe, expect, it } from 'vitest';
import { PublishStatus, Review, type ChangedField, type ContentState, type PublishEntry } from '../host/content/content-state';
import { FieldType } from '../host/content/field-types';
import { PageStatus } from '../host/content/page-status';
import { DEFAULT_POLICY } from '../host/content/publish-policy';
import { HistoryStatus, agoOf, historyRows, pageDots, trailOf } from './page-trail';

const change = (id: string, over: Partial<ChangedField> = {}): ChangedField => ({ id, label: id, group: 'Hero', type: FieldType.Text, file: 'index.html', was: 'a', now: 'b', ...over });

const entry = (status: PublishStatus, fields: ChangedField[], over: Partial<PublishEntry> = {}): PublishEntry => ({ id: `${status}-${fields[0].id}`, status, text: 'x', time: 1000, by: 'Cleo', fields, ...over });

const state = (over: Partial<ContentState> = {}): ContentState => ({ fields: [], problems: [], branch: null, base: 'main', review: Review.Editing, changed: [], entries: [], policy: DEFAULT_POLICY, deploy: 'main', site: null, remote: true, ...over });

const routeOf = (file: string) => (file === 'index.html' ? '/' : file === 'about.html' ? '/about' : null);

describe('pageDots', () => {
  it('marks pages by route: draft, published, and none for the untouched', () => {
    const content = state({ changed: [change('a', { file: 'about.html' })], entries: [entry(PublishStatus.Published, [change('b')])] });

    expect(pageDots(content, routeOf)).toEqual({ '/': PageStatus.Published, '/about': PageStatus.Draft });
  });

  it('ignores files that are not a page', () => {
    expect(pageDots(state({ changed: [change('a', { file: 'lib.ts' })] }), routeOf)).toEqual({});
  });
});

describe('trailOf', () => {
  it('names the latest person to touch a field, with the stage it is at', () => {
    const content = state({
      changed: [change('hero.title', { by: 'Ada', time: 5000 })],
      entries: [entry(PublishStatus.Published, [change('hero.title')], { time: 2000, by: 'Cleo' })]
    });

    expect(trailOf(content, 'hero.title')).toEqual({ by: 'Ada', time: 5000, status: HistoryStatus.Draft });
  });

  it('is empty for a field nobody changed', () => {
    expect(trailOf(state(), 'hero.title')).toBeNull();
  });
});

describe('historyRows', () => {
  it('lists every change with author, before and after, newest first', () => {
    const content = state({
      changed: [change('hero.cta', { by: 'Ada', time: 5000, was: 'x', now: 'y' })],
      entries: [entry(PublishStatus.Published, [change('hero.title', { was: 'Plan', now: 'Ship' })], { time: 2000 }), entry(PublishStatus.Reverted, [change('hero.sub')], { time: 3000 })]
    });

    const rows = historyRows(content, () => true);

    expect(rows.map((r) => [r.fieldId, r.by, r.was, r.now, r.status])).toEqual([
      ['hero.cta', 'Ada', 'x', 'y', HistoryStatus.Draft],
      ['hero.sub', 'Cleo', 'a', 'b', HistoryStatus.Reverted],
      ['hero.title', 'Cleo', 'Plan', 'Ship', HistoryStatus.Published]
    ]);
  });

  it('narrows to one page and names an author the host did not record', () => {
    const content = state({ changed: [change('a', { file: 'about.html' }), change('b')] });

    const rows = historyRows(content, (file) => file === 'index.html');

    expect(rows.map((r) => [r.fieldId, r.by])).toEqual([['b', 'Edited in code']]);
  });
});

describe('agoOf', () => {
  const NOW = 10_000_000;

  it('says how long ago, in the unit a person would use', () => {
    expect(agoOf(NOW - 20_000, NOW)).toBe('just now');
    expect(agoOf(NOW - 5 * 60_000, NOW)).toBe('5 min ago');
    expect(agoOf(NOW - 3 * 3_600_000, NOW)).toBe('3 h ago');
    expect(agoOf(NOW - 2 * 86_400_000, NOW)).toBe('2 d ago');
  });

  it('says nothing for a time the host did not record', () => {
    expect(agoOf(0, NOW)).toBe('');
  });
});
