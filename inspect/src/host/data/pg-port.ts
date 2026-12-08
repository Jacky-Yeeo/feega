import pg from 'pg';
import { parse } from 'pg-connection-string';
import { ViewMode } from './data-model';

const STATEMENT_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 5_000;
const BEGIN: Record<ViewMode, string> = { [ViewMode.Read]: 'BEGIN READ ONLY', [ViewMode.Write]: 'BEGIN READ WRITE' };

export type PgResult = { rows: Record<string, unknown>[]; count: number };

export type PgPort = { run: (url: string, sql: string, params: unknown[], mode: ViewMode) => Promise<PgResult> };

export function pinnedConfig(url: string, address: string): pg.ClientConfig {
  const { host, ssl, port, database, ...rest } = parse(url);
  const certified = typeof ssl === 'object' ? { ...ssl, cert: ssl.cert ?? undefined } : {};
  const encrypted = ssl ? { ssl: { ...certified, servername: host ?? undefined } } : {};

  return { ...rest, database: database ?? undefined, host: address, port: port ? Number(port) : undefined, ...encrypted };
}

const limits = { connectionTimeoutMillis: CONNECT_TIMEOUT_MS, statement_timeout: STATEMENT_TIMEOUT_MS };

async function runOn(config: pg.ClientConfig, sql: string, params: unknown[], mode: ViewMode): Promise<PgResult> {
  const client = new pg.Client({ ...config, ...limits });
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

export const realPg: PgPort = { run: (url, sql, params, mode) => runOn({ connectionString: url }, sql, params, mode) };

export const pinnedPg = (address: string): PgPort => ({ run: (url, sql, params, mode) => runOn(pinnedConfig(url, address), sql, params, mode) });
