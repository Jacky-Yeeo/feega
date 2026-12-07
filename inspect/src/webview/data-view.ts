import type { Cell, DataResult, Row, ShowSpec } from '../host/data/data-model';

export enum SortDir {
  Asc = 'asc',
  Desc = 'desc'
}

export type Sort = { column: string; dir: SortDir } | null;

const CHART = { w: 720, h: 240, left: 44, right: 16, top: 16, bottom: 30 };
const Y_TICKS = 4;

export const chartBox = CHART;

export const columnsOf = (show: ShowSpec, rows: Row[]): string[] => show.columns ?? Object.keys(rows[0] ?? {});

export const label = (key: string) => key.replaceAll('_', ' ');

const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

export function text(value: Cell | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    return value.toLocaleString('en-US');
  }
  const iso = typeof value === 'string' ? ISO_DATETIME.exec(value) : null;

  return iso ? `${iso[1]} ${iso[2]}` : String(value);
}

export function filtered(rows: Row[], query: string): Row[] {
  const needle = query.trim().toLowerCase();

  return needle ? rows.filter((row) => Object.values(row).some((v) => text(v).toLowerCase().includes(needle))) : rows;
}

const empty = (v: Cell | undefined) => v === null || v === undefined;

const order = (a: Cell | undefined, b: Cell | undefined) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true }));

export function sorted(rows: Row[], sort: Sort): Row[] {
  if (!sort) {
    return rows;
  }
  const sign = sort.dir === SortDir.Asc ? 1 : -1;


  return [...rows].sort((a, b) => {
    const [x, y] = [a[sort.column], b[sort.column]];
    if (empty(x) || empty(y)) {
      return Number(empty(x)) - Number(empty(y));
    }

    return sign * order(x, y);
  });
}

export function initialSort(show: ShowSpec): Sort {
  const [column, dir] = (show.sort ?? '').split(' ');

  return column ? { column, dir: dir === SortDir.Desc ? SortDir.Desc : SortDir.Asc } : null;
}

export const nextSort = (sort: Sort, column: string): Sort => {
  if (sort?.column !== column) {
    return { column, dir: SortDir.Asc };
  }

  return sort.dir === SortDir.Asc ? { column, dir: SortDir.Desc } : null;
};

export function bigNumber(result: DataResult): { value: string; caption: string } | null {
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  const key = result.show.value ?? Object.keys(row)[0];

  return { value: text(row[key]), caption: result.show.label ?? label(key) };
}

export type Point = { x: number; y: number; name: string; value: number };

export function chartPoints(result: DataResult): { points: Point[]; ticks: { y: number; text: string }[]; floor: number; step: number } {
  const { x = '', y = '' } = result.show;
  const values = result.rows.map((row) => Number(row[y] ?? 0));
  const top = Math.max(1, ...values);
  const high = Math.ceil(top / Y_TICKS) * Y_TICKS;
  const span = CHART.w - CHART.left - CHART.right;
  const step = span / Math.max(1, values.length);
  const floor = CHART.h - CHART.bottom;
  const inner = floor - CHART.top;
  const points = values.map((value, i) => ({ x: CHART.left + step * (i + 0.5), y: CHART.top + (1 - value / high) * inner, name: text(result.rows[i][x]), value }));
  const ticks = Array.from({ length: Y_TICKS + 1 }, (_, i) => ({ y: CHART.top + (i / Y_TICKS) * inner, text: text(Math.round(high * (1 - i / Y_TICKS))) }));

  return { points, ticks, floor, step };
}

export function highlightSelector(result: DataResult, row: Row): string | null {
  const spec = result.highlight;
  const value = spec ? row[spec.column] : null;
  if (!spec || value === null || value === undefined) {
    return null;
  }

  return spec.selector.replaceAll('{value}', String(value).replace(/["\\]/g, '\\$&'));
}
