export type SqlVerdict = { ok: true; sql: string } | { ok: false; problem: string };

const READS = /^(select|with|values|table)\b/i;

function withoutLiterals(sql: string): string {
  return sql.replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, '""');
}

function withoutComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

export function readOnlySql(raw: string): SqlVerdict {
  const sql = withoutComments(raw).trim().replace(/;+\s*$/, '');
  const runnable = raw.trim().replace(/;+\s*$/, '');
  if (!sql) {
    return { ok: false, problem: 'The query is empty' };
  }
  if (withoutLiterals(sql).includes(';')) {
    return { ok: false, problem: 'The query must be one statement' };
  }
  if (!READS.test(sql)) {
    return { ok: false, problem: 'Only SELECT queries run here. This view is read-only' };
  }

  return { ok: true, sql: runnable };
}
