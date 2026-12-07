import { describe, expect, it } from 'vitest';
import { readOnlySql } from './sql-guard';

describe('readOnlySql', () => {
  it.each(['select 1', '  SELECT * from t;', 'with a as (select 1) select * from a', '-- note\nselect 1', '/* x */ select 1', "select ';' as semi"])('lets %j through', (sql) => {
    expect(readOnlySql(sql).ok).toBe(true);
  });

  it.each([
    ['insert into t values (1)', /only select/i],
    ['update t set a = 1', /only select/i],
    ['delete from t', /only select/i],
    ['drop table t', /only select/i],
    ['select 1; drop table t', /one statement/i],
    ['', /empty/i]
  ])('rejects %j', (sql, why) => {
    const verdict = readOnlySql(sql);
    expect(verdict.ok).toBe(false);
    expect(verdict.ok ? '' : verdict.problem).toMatch(why);
  });

  it('strips the trailing semicolon from what it returns', () => {
    const verdict = readOnlySql('select 1;');
    expect(verdict).toEqual({ ok: true, sql: 'select 1' });
  });

  it('runs the query as written, comment markers inside strings kept', () => {
    expect(readOnlySql("select '--x' as a")).toEqual({ ok: true, sql: "select '--x' as a" });
  });
});
