import { describe, expect, it } from 'vitest';
import { ChartType, Shape, SourceKind, ViewMode, type DataResult, type Row } from '../host/data/data-model';
import { SortDir, text, bigNumber, initialSort, chartPoints, columnsOf, filtered, highlightSelector, nextSort, sorted } from './data-view';

const rows: Row[] = [
  { name: 'Ada', n: 10, at: '2026-01-02' },
  { name: 'bo', n: 2, at: '2026-01-01' },
  { name: 'Cy', n: null, at: '2026-01-03' }
];

const result = (over: Partial<DataResult>): DataResult => ({ id: 'a', title: 'A', description: '', shape: Shape.Table, show: { shape: Shape.Table }, mode: ViewMode.Read, source: SourceKind.Files, rows, total: rows.length, at: 0, ...over });

describe('data-view', () => {
  it('uses declared columns, else the first row keys', () => {
    expect(columnsOf({ shape: Shape.Table }, rows)).toEqual(['name', 'n', 'at']);
    expect(columnsOf({ shape: Shape.Table, columns: ['n'] }, rows)).toEqual(['n']);
  });

  it('shows timestamps as date and minutes, other text untouched', () => {
    expect(text('2026-11-30T17:36:39.609Z')).toBe('2026-11-30 17:36');
    expect(text('2026-11-30')).toBe('2026-11-30');
    expect(text(1234)).toBe('1,234');
    expect(text(null)).toBe('');
  });

  it('searches every cell, ignoring case', () => {
    expect(filtered(rows, 'BO').map((r) => r.name)).toEqual(['bo']);
    expect(filtered(rows, '  ')).toBe(rows);
  });

  it('sorts numbers as numbers, nulls last, both ways', () => {
    expect(sorted(rows, { column: 'n', dir: SortDir.Asc }).map((r) => r.name)).toEqual(['bo', 'Ada', 'Cy']);
    expect(sorted(rows, { column: 'n', dir: SortDir.Desc }).map((r) => r.name)).toEqual(['Ada', 'bo', 'Cy']);
  });

  it('cycles a column through asc, desc, off', () => {
    const asc = nextSort(null, 'n');
    const desc = nextSort(asc, 'n');
    expect([asc?.dir, desc?.dir, nextSort(desc, 'n')]).toEqual([SortDir.Asc, SortDir.Desc, null]);
  });

  it('starts from the declared sort', () => {
    expect(initialSort({ shape: Shape.Table, sort: 'date desc' })).toEqual({ column: 'date', dir: SortDir.Desc });
    expect(initialSort({ shape: Shape.Table, sort: 'date' })).toEqual({ column: 'date', dir: SortDir.Asc });
    expect(initialSort({ shape: Shape.Table })).toBeNull();
  });

  it('shows the declared value column, else the first', () => {
    expect(bigNumber(result({ rows: [{ total: 1234, other: 1 }] }))).toEqual({ value: '1,234', caption: 'total' });
    expect(bigNumber(result({ rows: [{ total: 1, other: 7 }], show: { shape: Shape.Number, value: 'other', label: 'Visits' } }))).toEqual({ value: '7', caption: 'Visits' });
    expect(bigNumber(result({ rows: [] }))).toBeNull();
  });

  it('puts chart points inside the box, the highest at the top tick', () => {
    const { points, ticks } = chartPoints(result({ show: { shape: Shape.Chart, x: 'name', y: 'n', chart: ChartType.Bar }, rows: [{ name: 'a', n: 4 }, { name: 'b', n: 0 }] }));
    expect(points[0].y).toBe(ticks[0].y);
    expect(points[1].y).toBe(ticks[4].y);
    expect(ticks.map((t) => t.text)).toEqual(['4', '3', '2', '1', '0']);
  });

  it('builds a highlight selector from a row, escaping quotes', () => {
    const r = result({ highlight: { selector: '[data-id="{value}"]', column: 'name' } });
    expect(highlightSelector(r, { name: 'a"b' })).toBe('[data-id="a\\"b"]');
    expect(highlightSelector(r, { name: null })).toBeNull();
    expect(highlightSelector(result({}), { name: 'x' })).toBeNull();
  });
});
