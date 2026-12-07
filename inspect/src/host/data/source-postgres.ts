import { SourceKind, ViewMode, type Cell, type Row, type SourceSpec, type WriteSpec } from './data-model';
import type { Env } from './env-file';
import type { PgPort } from './pg-port';
import { readOnlySql } from './sql-guard';

type Postgres = Extract<SourceSpec, { kind: SourceKind.Postgres }>;
export type PgDeps = { env: Env; pg: PgPort };
export type Change = { key: Cell; column: string; value: Cell };

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const isIdent = (name: string) => name.split('.').every((part) => IDENT.test(part));

const quoted = (name: string) => name.split('.').map((part) => `"${part}"`).join('.');

export function cellOf(value: unknown): Cell {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return value as Cell;
}

export const rowOf = (raw: Record<string, unknown>): Row => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, cellOf(v)]));

export async function readPostgres(spec: Postgres, { env, pg }: PgDeps): Promise<Row[]> {
  const verdict = readOnlySql(spec.query);
  if (!verdict.ok) {
    throw new Error(verdict.problem);
  }
  const result = await pg.run(env.value(spec.urlEnv), verdict.sql, [], ViewMode.Read);

  return result.rows.map(rowOf);
}

export async function writePostgres(spec: Postgres, write: WriteSpec, change: Change, { env, pg }: PgDeps): Promise<void> {
  const sql = `UPDATE ${quoted(write.table)} SET ${quoted(change.column)} = $1 WHERE ${quoted(write.key)} = $2`;
  const result = await pg.run(env.value(spec.urlEnv), sql, [change.value, change.key], ViewMode.Write);
  if (result.count !== 1) {
    throw new Error(`Expected to change one row in ${write.table}, changed ${result.count}`);
  }
}
