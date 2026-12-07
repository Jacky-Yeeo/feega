import { describe, expect, it } from 'vitest';
import { SourceKind, ViewMode } from './data-model';
import type { Env } from './env-file';
import type { PgPort } from './pg-port';
import { cellOf } from './cells';
import { readPostgres, writePostgres } from './source-postgres';

const spec = { kind: SourceKind.Postgres as const, urlEnv: 'DATABASE_URL', query: 'select * from t' };
const write = { table: 'public.testimonials', key: 'id', columns: ['published'] };

const env: Env = {
  value: (name) => {
    if (name !== 'DATABASE_URL') {
      throw new Error(`Missing env var ${name}. Add it to .env`);
    }

    return 'postgres://localhost/db';
  },
  fill: (t) => t,
  scrub: (t) => t
};

function fake(rows: Record<string, unknown>[] = [], count = 1) {
  const calls: { url: string; sql: string; params: unknown[]; mode: ViewMode }[] = [];
  const pg: PgPort = { run: async (url, sql, params, mode) => (calls.push({ url, sql, params, mode }), { rows, count }) };

  return { pg, calls };
}

describe('readPostgres', () => {
  it('resolves the connection by variable name and runs in a read-only transaction', async () => {
    const { pg, calls } = fake([{ a: 1 }]);
    await readPostgres(spec, { env, pg });
    expect(calls).toEqual([{ url: 'postgres://localhost/db', sql: 'select * from t', params: [], mode: ViewMode.Read }]);
  });

  it('rejects a non-SELECT query before touching the database', async () => {
    const { pg, calls } = fake();
    await expect(readPostgres({ ...spec, query: 'delete from t' }, { env, pg })).rejects.toThrow(/Only SELECT/);
    expect(calls).toEqual([]);
  });

  it('fails with the missing variable name', async () => {
    const { pg } = fake();
    await expect(readPostgres({ ...spec, urlEnv: 'NOPE' }, { env, pg })).rejects.toThrow('Missing env var NOPE');
  });

  it('turns dates, bigints and json into plain cells', async () => {
    const { pg } = fake([{ at: new Date('2026-01-02T03:04:05Z'), n: 5n, j: { a: 1 }, z: null }]);
    expect(await readPostgres(spec, { env, pg })).toEqual([{ at: '2026-01-02T03:04:05.000Z', n: 5, j: '{"a":1}', z: null }]);
    expect(cellOf(undefined)).toBeNull();
    expect(cellOf(['a', 'b'])).toBe('a · b');
    expect(cellOf([{ a: 1 }])).toBe('[{"a":1}]');
  });
});

describe('writePostgres', () => {
  it('updates one declared column by key with parameters, in a write transaction', async () => {
    const { pg, calls } = fake();
    await writePostgres(spec, write, { key: 7, column: 'published', value: true }, { env, pg });
    expect(calls).toEqual([{ url: 'postgres://localhost/db', sql: 'UPDATE "public"."testimonials" SET "published" = $1 WHERE "id" = $2', params: [true, 7], mode: ViewMode.Write }]);
  });

  it('fails when it did not change exactly one row', async () => {
    const { pg } = fake([], 0);
    await expect(writePostgres(spec, write, { key: 7, column: 'published', value: true }, { env, pg })).rejects.toThrow(/changed 0/);
  });
});
