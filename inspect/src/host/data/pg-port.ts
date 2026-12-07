import pg from 'pg';
import { ViewMode } from './data-model';

const STATEMENT_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 5_000;
const BEGIN: Record<ViewMode, string> = { [ViewMode.Read]: 'BEGIN READ ONLY', [ViewMode.Write]: 'BEGIN READ WRITE' };

export type PgResult = { rows: Record<string, unknown>[]; count: number };

export type PgPort = { run: (url: string, sql: string, params: unknown[], mode: ViewMode) => Promise<PgResult> };

export const realPg: PgPort = {
  async run(url, sql, params, mode) {
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: CONNECT_TIMEOUT_MS, statement_timeout: STATEMENT_TIMEOUT_MS });
    await client.connect();
    try {
      await client.query(BEGIN[mode]);
      const result = await client.query(sql, params);
      await client.query(mode === ViewMode.Write ? 'COMMIT' : 'ROLLBACK');

      return { rows: result.rows, count: result.rowCount ?? 0 };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      await client.end().catch(() => undefined);
    }
  }
};
