import { describe, expect, it } from 'vitest';
import { Shape, SourceKind, ViewMode, type DataSummary } from '../host/data/data-model';
import { changeKey, countOf, groupViews, settle, stage, type Pending } from './data-edit';

const view = (id: string, title: string, source: SourceKind, description = ''): DataSummary => ({ id, title, description, shape: Shape.Table, source, mode: ViewMode.Read });

describe('pending changes', () => {
  it('stages a change keyed by row and column', () => {
    const pending = stage({}, 7, 'name', 'Bo', 'Ada');
    expect(pending[changeKey(7, 'name')]).toEqual({ key: 7, column: 'name', value: 'Bo', original: 'Ada' });
    expect(countOf(pending)).toBe(1);
  });

  it('drops the change when the value goes back to the original', () => {
    const pending = stage(stage({}, 7, 'name', 'Bo', 'Ada'), 7, 'name', 'Ada', 'Ada');
    expect(countOf(pending)).toBe(0);
  });

  it('keeps the latest value for the same cell', () => {
    const pending = stage(stage({}, 7, 'n', 1, 0), 7, 'n', 2, 0);
    expect(Object.values(pending).map((c) => c.value)).toEqual([2]);
  });

  it('settles the saved changes and keeps the failed ones', () => {
    const start: Pending = stage(stage({}, 1, 'a', 'x', 'y'), 2, 'a', 'x', 'y');
    const left = settle(start, { [changeKey(1, 'a')]: { ok: true }, [changeKey(2, 'a')]: { ok: false, reason: 'boom' } });
    expect(Object.keys(left)).toEqual([changeKey(2, 'a')]);
  });

  it('hands back the same object when nothing settled', () => {
    const start = stage({}, 1, 'a', 'x', 'y');
    expect(settle(start, {})).toBe(start);
  });

  it('tells a number key from the same text key apart', () => {
    expect(changeKey(1, 'a')).not.toBe(changeKey('1', 'a'));
  });
});

describe('groupViews', () => {
  const views = [view('w', 'Waitlist', SourceKind.Postgres), view('v', 'Visits', SourceKind.Http, 'per day'), view('c', 'Changelog', SourceKind.Files), view('t', 'Testimonials', SourceKind.Postgres)];

  it('groups by source in a fixed order, skipping empty groups', () => {
    expect(groupViews(views, '').map((g) => [g.label, g.views.map((v) => v.id)])).toEqual([
      ['Database', ['w', 't']],
      ['API', ['v']],
      ['Files', ['c']]
    ]);
    expect(groupViews([views[2]], '').map((g) => g.label)).toEqual(['Files']);
  });

  it('filters by title or description, ignoring case', () => {
    expect(groupViews(views, 'TESTI').flatMap((g) => g.views.map((v) => v.id))).toEqual(['t']);
    expect(groupViews(views, 'per day').flatMap((g) => g.views.map((v) => v.id))).toEqual(['v']);
    expect(groupViews(views, 'zzz')).toEqual([]);
  });
});
