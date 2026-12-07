import { describe, expect, it } from 'vitest';
import { Audience } from './data-model';
import { parseView } from './view-spec';

const pg = { kind: 'postgres', urlEnv: 'DATABASE_URL', query: 'select * from waitlist' };
const table = { shape: 'table' };

const ok = (raw: unknown) => {
  const parsed = parseView(JSON.stringify(raw));
  if (!parsed.ok) {
    throw new Error(parsed.problem);
  }

  return parsed.view;
};

const problem = (raw: unknown | string) => {
  const parsed = parseView(typeof raw === 'string' ? raw : JSON.stringify(raw));

  return parsed.ok ? null : parsed.problem;
};

describe('parseView', () => {
  it('reads a minimal read-only view', () => {
    const view = ok({ title: 'Signups', source: pg, show: table });
    expect(view).toMatchObject({ title: 'Signups', mode: 'read', source: { kind: 'postgres', urlEnv: 'DATABASE_URL' }, show: { shape: 'table' } });
  });

  it('reads the audience, agency unless the view says client', () => {
    const base = { title: 'T', source: { kind: 'files', path: 'a.json', format: 'json' }, show: { shape: 'table' } };

    expect(parseView(JSON.stringify(base))).toMatchObject({ ok: true, view: { audience: Audience.Agency } });
    expect(parseView(JSON.stringify({ ...base, audience: 'client' }))).toMatchObject({ ok: true, view: { audience: Audience.Client } });
    expect(parseView(JSON.stringify({ ...base, audience: 'everyone' }))).toMatchObject({ ok: true, view: { audience: Audience.Agency } });
  });

  it('rejects text that is not JSON', () => {
    expect(problem('{ nope')).toMatch(/not valid JSON/);
  });

  it('names a missing title', () => {
    expect(problem({ source: pg, show: table })).toMatch(/title/);
  });

  it('rejects an unknown source kind and lists the valid ones', () => {
    expect(problem({ title: 'x', source: { kind: 'mongo' }, show: table })).toMatch(/postgres, http, files/);
  });

  it('rejects an inlined connection string', () => {
    expect(problem({ title: 'x', source: { ...pg, urlEnv: 'postgres://u:p@h/db' }, show: table })).toMatch(/variable name/);
  });

  it('rejects a secret header that is not an env placeholder', () => {
    const source = { kind: 'http', url: 'https://x.test/rest/v1/t', headers: { apikey: 'eyJhbGciOi' } };
    expect(problem({ title: 'x', source, show: table })).toMatch(/apikey/);
  });

  it('accepts a secret header written as an env placeholder', () => {
    const source = { kind: 'http', url: '${SUPABASE_URL}/rest/v1/t', headers: { apikey: '${SUPABASE_ANON_KEY}' } };
    expect(ok({ title: 'x', source, show: table }).source).toMatchObject({ kind: 'http' });
  });

  it('requires the fields the shape needs', () => {
    expect(problem({ title: 'x', source: pg, show: { shape: 'chart', x: 'day' } })).toMatch(/chart.*y/);
    expect(problem({ title: 'x', source: pg, show: { shape: 'cards' } })).toMatch(/cards.*title/);
  });

  it('defaults the chart type to line', () => {
    expect(ok({ title: 'x', source: pg, show: { shape: 'chart', x: 'd', y: 'n' } }).show.chart).toBe('line');
  });

  it('accepts a sort and rejects a malformed one', () => {
    expect(ok({ title: 'x', source: pg, show: { shape: 'table', sort: 'date desc' } }).show.sort).toBe('date desc');
    expect(problem({ title: 'x', source: pg, show: { shape: 'table', sort: 'date; drop' } })).toMatch(/show.sort/);
  });

  it('write mode needs a write block', () => {
    expect(problem({ title: 'x', source: pg, show: table, mode: 'write' })).toMatch(/write/);
  });

  it('write mode is refused for a source that cannot write', () => {
    const source = { kind: 'files', path: 'a.json', format: 'json' };
    const write = { table: 't', key: 'id', columns: ['published'] };
    expect(problem({ title: 'x', source, show: table, mode: 'write', write })).toMatch(/files.*read-only/);
  });

  it('write mode rejects unsafe identifiers', () => {
    const write = { table: 't; drop table t', key: 'id', columns: ['published'] };
    expect(problem({ title: 'x', source: pg, show: table, mode: 'write', write })).toMatch(/identifier/);
  });

  it('accepts write mode on postgres', () => {
    const write = { table: 'public.testimonials', key: 'id', columns: ['published'] };
    expect(ok({ title: 'x', source: pg, show: table, mode: 'write', write }).write).toEqual(write);
  });

  it('ignores a write block when the mode is read', () => {
    const write = { table: 't', key: 'id', columns: ['published'] };
    expect(ok({ title: 'x', source: pg, show: table, write }).write).toBeUndefined();
  });

  it('accepts declared column types and rejects a wrong one', () => {
    const write = { table: 't', key: 'id', columns: ['seen'], types: { seen: 'date' } };
    expect(ok({ title: 'x', source: pg, show: table, mode: 'write', write }).write?.types).toEqual({ seen: 'date' });
    expect(problem({ title: 'x', source: pg, show: table, mode: 'write', write: { ...write, types: { seen: 'blob' } } })).toMatch(/write.types.seen/);
    expect(problem({ title: 'x', source: pg, show: table, mode: 'write', write: { ...write, types: { other: 'text' } } })).toMatch(/write.types.other/);
  });
});
