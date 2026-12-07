import { Audience, ColumnType, ChartType, Shape, ViewMode, type HighlightSpec, type ShowSpec, type ViewSpec, type WriteSpec } from './data-model';
import { isIdent } from './source-postgres';
import { isWritable, parseSource, type Parsed } from './sources';

type Raw = Record<string, unknown>;
export type ParsedView = { ok: true; view: ViewSpec } | { ok: false; problem: string };

const SHAPES = Object.values(Shape);
const SHAPE_NEEDS: Record<Shape, (keyof ShowSpec)[]> = {
  [Shape.Table]: [],
  [Shape.Cards]: ['title'],
  [Shape.List]: ['title'],
  [Shape.Number]: [],
  [Shape.Chart]: ['x', 'y']
};
const SHOW_TEXT: (keyof ShowSpec)[] = ['title', 'subtitle', 'body', 'badge', 'value', 'label', 'x', 'y', 'sort'];
const SORT = /^\w+( asc| desc)?$/;

const bad = (problem: string): { ok: false; problem: string } => ({ ok: false, problem });

function parseShow(raw: Raw): Parsed<ShowSpec> {
  const shape = SHAPES.find((s) => s === raw.shape);
  if (!shape) {
    return bad(`show.shape must be one of ${SHAPES.join(', ')}`);
  }
  const show: ShowSpec = { shape };
  for (const key of SHOW_TEXT) {
    if (typeof raw[key] === 'string' && raw[key]) {
      (show as Record<string, unknown>)[key] = raw[key];
    }
  }
  if (Array.isArray(raw.columns) && raw.columns.every((c) => typeof c === 'string')) {
    show.columns = raw.columns as string[];
  }
  if (show.sort && !SORT.test(show.sort)) {
    return bad('show.sort must be a column name, optionally followed by asc or desc');
  }
  const missing = SHAPE_NEEDS[shape].filter((k) => !show[k]);
  if (missing.length) {
    return bad(`${shape} requires show.${missing.join(', show.')}`);
  }
  if (shape === Shape.Chart) {
    show.chart = Object.values(ChartType).find((c) => c === raw.chart) ?? ChartType.Line;
  }

  return { ok: true, value: show };
}

function parseWrite(raw: unknown): Parsed<WriteSpec> {
  const w = (raw ?? {}) as Raw;
  const columns = Array.isArray(w.columns) ? (w.columns as unknown[]) : [];
  const names = [w.table, w.key, ...columns];
  if (typeof w.table !== 'string' || typeof w.key !== 'string' || !columns.length) {
    return bad('write needs table, key and columns, for example {"table":"posts","key":"id","columns":["published"]}');
  }
  if (!names.every((n) => typeof n === 'string' && isIdent(n))) {
    return bad('write.table, write.key and write.columns must be plain SQL identifiers');
  }

  const types = Object.fromEntries(Object.entries((w.types ?? {}) as Raw));
  const unknown = Object.entries(types).find(([name, type]) => !columns.includes(name) || !Object.values(ColumnType).includes(type as ColumnType));
  if (unknown) {
    return bad(`write.types.${unknown[0]} must name a declared column and one of ${Object.values(ColumnType).join(', ')}`);
  }

  return { ok: true, value: { table: w.table, key: w.key, columns: columns as string[], ...(Object.keys(types).length && { types: types as Record<string, ColumnType> }) } };
}

function parseHighlight(raw: unknown): HighlightSpec | undefined {
  const h = (raw ?? {}) as Raw;

  return typeof h.selector === 'string' && typeof h.column === 'string' ? { selector: h.selector, column: h.column } : undefined;
}

export function parseView(textual: string): ParsedView {
  let raw: Raw;
  try {
    raw = JSON.parse(textual) as Raw;
  } catch {
    return bad('The file is not valid JSON');
  }
  if (typeof raw.title !== 'string' || !raw.title.trim()) {
    return bad('title is required');
  }
  const source = parseSource(raw.source);
  if (!source.ok) {
    return source;
  }
  const show = parseShow((raw.show ?? {}) as Raw);
  if (!show.ok) {
    return show;
  }
  const mode = raw.mode === ViewMode.Write ? ViewMode.Write : ViewMode.Read;
  const audience = raw.audience === Audience.Client ? Audience.Client : Audience.Agency;
  const base = { audience, title: raw.title.trim(), description: typeof raw.description === 'string' ? raw.description : '', source: source.value, show: show.value, mode, highlight: parseHighlight(raw.highlight) };
  if (mode === ViewMode.Read) {
    return { ok: true, view: base };
  }
  if (!isWritable(source.value.kind)) {
    return bad(`mode "write" is not available for ${source.value.kind} sources, they are read-only`);
  }
  const write = parseWrite(raw.write);
  if (!write.ok) {
    return write;
  }

  return { ok: true, view: { ...base, write: write.value } };
}
