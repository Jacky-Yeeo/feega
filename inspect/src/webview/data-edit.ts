import { SourceKind, type Cell, type DataSummary } from '../host/data/data-model';

export type Change = { key: Cell; column: string; value: Cell; original: Cell };
export type Pending = Record<string, Change>;
export type Outcome = { ok: boolean; reason?: string };
export type Outcomes = Record<string, Outcome>;

export const changeKey = (key: Cell, column: string) => `${typeof key}:${String(key)}|${column}`;

export function stage(pending: Pending, key: Cell, column: string, value: Cell, original: Cell): Pending {
  const { [changeKey(key, column)]: _dropped, ...rest } = pending;

  return value === original ? rest : { ...rest, [changeKey(key, column)]: { key, column, value, original } };
}

export function settle(pending: Pending, outcomes: Outcomes): Pending {
  const kept = Object.entries(pending).filter(([k]) => !outcomes[k]?.ok);

  return kept.length === countOf(pending) ? pending : Object.fromEntries(kept);
}

export const countOf = (pending: Pending) => Object.keys(pending).length;

export type ViewGroup = { kind: SourceKind; label: string; views: DataSummary[] };

const GROUPS: { kind: SourceKind; label: string }[] = [
  { kind: SourceKind.Postgres, label: 'Database' },
  { kind: SourceKind.Http, label: 'API' },
  { kind: SourceKind.Files, label: 'Files' }
];

export function groupViews(views: DataSummary[], query: string): ViewGroup[] {
  const needle = query.trim().toLowerCase();
  const shown = needle ? views.filter((v) => `${v.title} ${v.description}`.toLowerCase().includes(needle)) : views;

  return GROUPS.map((g) => ({ ...g, views: shown.filter((v) => v.source === g.kind) })).filter((g) => g.views.length);
}
