import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SourceKind } from './data-model';
import { envOf } from './env-file';
import { hasPostgres, startPostgres, type LocalPostgres } from './local-postgres';
import { realPg } from './pg-port';
import { readPostgres, writePostgres } from './source-postgres';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const enabled = hasPostgres();
let db: LocalPostgres;

const spec = (query: string) => ({ kind: SourceKind.Postgres as const, urlEnv: 'DATABASE_URL', query });
const write = { table: 'testimonials', key: 'id', columns: ['published'] };

async function deps() {
  const root = await mkdtemp(join(tmpdir(), 'pg-env-'));
  await writeFile(join(root, '.env'), `DATABASE_URL=${db.url}\n`);

  return { env: await envOf(root), pg: realPg };
}

describe.skipIf(!enabled)('postgres against a real local server', () => {
  beforeAll(async () => {
    db = startPostgres();
    const client = new pg.Client({ connectionString: db.url });
    await client.connect();
    await client.query("create table testimonials (id serial primary key, author text, quote text, published boolean default false, created_at timestamptz default now())");
    await client.query("insert into testimonials (author, quote) values ('Ada', 'Great'), ('Bo', 'Fine')");
    await client.end();
  }, 60_000);

  afterAll(() => db?.stop());

  it('reads rows', async () => {
    const rows = await readPostgres(spec('select id, author, published from testimonials order by id'), await deps());
    expect(rows).toEqual([
      { id: 1, author: 'Ada', published: false },
      { id: 2, author: 'Bo', published: false }
    ]);
  });

  it('rejects a write hidden in a CTE through the READ ONLY transaction', async () => {
    const query = 'with gone as (delete from testimonials returning id) select * from gone';
    await expect(readPostgres(spec(query), await deps())).rejects.toThrow(/read-only transaction/);
    const rows = await readPostgres(spec('select count(*)::int as n from testimonials'), await deps());
    expect(rows).toEqual([{ n: 2 }]);
  });

  it('rejects a function with side effects through the READ ONLY transaction', async () => {
    await expect(readPostgres(spec("select set_config('a.b', 'c', false), nextval('testimonials_id_seq')"), await deps())).rejects.toThrow(/read-only transaction/);
  });

  it('writes one declared column and a read sees it', async () => {
    await writePostgres(spec(''), write, { key: 2, column: 'published', value: true }, await deps());
    const rows = await readPostgres(spec('select id, published from testimonials order by id'), await deps());
    expect(rows).toEqual([
      { id: 1, published: false },
      { id: 2, published: true }
    ]);
  });

  it('writing a key that does not exist fails and changes nothing', async () => {
    await expect(writePostgres(spec(''), write, { key: 99, column: 'published', value: true }, await deps())).rejects.toThrow(/changed 0/);
  });

  it('says connection refused plainly', async () => {
    const root = await mkdtemp(join(tmpdir(), 'pg-env-'));
    await writeFile(join(root, '.env'), 'DATABASE_URL=postgres://feega@127.0.0.1:1/app\n');
    await expect(readPostgres(spec('select 1'), { env: await envOf(root), pg: realPg })).rejects.toThrow(/ECONNREFUSED/);
  });
});
