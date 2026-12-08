import { ERROR_EVENTS } from '$lib/admin/errors';
import { PARAM_COLUMNS } from '$lib/admin/event-params';
import { USAGE_COLUMNS, type UsageRow } from '$lib/admin/usage-row';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { SOURCE_EVENTS, type SourceRow } from '$lib/admin/sources';
import { REMOTE_MCP_VERSION } from '$lib/server/telemetry/mcp-session';
import type { SourceRowSource } from './stats-sources';
import type { Surrounding, UsageRowSource } from './usage-rows';

const USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/admin/usage-rows-db.ts'));

const PAGE_SIZE = 1000;
const MAX_PAGES = 100;
const NEIGHBOURS = 10;
const SEMVER = '^\\d+\\.\\d+\\.\\d+';
const SOURCE_COLUMNS = 'install_id, session_id, created_at, event, editor, host, launched_by, agent, ci';
const MISSING_COLUMN_CODES = ['42703', 'PGRST204'];
const SESSION_EVENT = 'mcp_session';
const ERROR_FILTER = `error_class.not.is.null,event.in.(${ERROR_EVENTS.join(',')})`;

type Result<T> = PromiseLike<{ data: T | null; error: unknown }>;

type Query = {
  filter: (column: string, operator: string, value: string) => Query;
  gte: (column: string, value: string) => Query;
  lt: (column: string, value: string) => Query;
  eq: (column: string, value: string) => Query;
  or: (filters: string) => Query;
  order: (column: string, options?: { ascending: boolean }) => Query;
  limit: (count: number) => Result<UsageRow[]>;
  range: (from: number, to: number) => Result<UsageRow[]>;
};

type Db = {
  from: (table: 'usage_events') => { select: (columns: string) => Query };
  rpc: (name: 'admin_excluded_installs', args: { p_exclude: boolean }) => Result<{ install_id: string }[]>;
};

function db() {
  if (!USE) {
    throw new Error('admin usage rows service role use not declared');
  }

  return createServiceRoleDb(USE) as unknown as Db;
}

const DETAIL_COLUMNS = [...new Set([...USAGE_COLUMNS.split(', '), ...PARAM_COLUMNS])].join(', ');

const select = (columns = USAGE_COLUMNS) => db().from('usage_events').select(columns).filter('ext_version', 'match', SEMVER);

async function unwrap(result: Result<UsageRow[]>) {
  const { data, error } = await result;

  if (error || data === null) {
    throw error ?? new Error('usage_events returned nothing');
  }

  return data;
}

async function pages(build: () => Query): Promise<UsageRow[]> {
  const rows: UsageRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await unwrap(build().order('created_at').order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1));

    rows.push(...data);

    if (data.length < PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

async function excludedInstalls() {
  const { data, error } = await db().rpc('admin_excluded_installs', { p_exclude: true });

  if (error || data === null) {
    throw error ?? new Error('admin_excluded_installs returned nothing');
  }

  return data.map((entry) => entry.install_id);
}

async function around(eventId: string): Promise<Surrounding | null> {
  const [at] = await unwrap(select(DETAIL_COLUMNS).eq('id', eventId).limit(1));

  if (!at) {
    return null;
  }

  const [before, after] = await Promise.all([
    unwrap(select(DETAIL_COLUMNS).eq('install_id', at.install_id).lt('created_at', at.created_at).order('created_at', { ascending: false }).limit(NEIGHBOURS)),
    unwrap(select(DETAIL_COLUMNS).eq('install_id', at.install_id).gte('created_at', at.created_at).order('created_at').limit(NEIGHBOURS + 1))
  ]);

  return { before, at, after: after.filter((row) => row.id !== at.id) };
}

const sourceRows = (columns: string, from: string) => db().from('usage_events').select(columns).gte('created_at', from);

const withoutHost = (rows: SourceRow[]) => rows.map((row) => ({ ...row, host: null }));

async function sourcePages(columns: string, from: string, narrow: (query: Query) => Query): Promise<SourceRow[]> {
  const rows: SourceRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await narrow(sourceRows(columns, from)).order('created_at').order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (error || data === null) {
      throw error ?? new Error('usage_events returned nothing');
    }

    rows.push(...(data as unknown as SourceRow[]));

    if (data.length < PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

const installed = (query: Query) => query.filter('ext_version', 'match', SEMVER).filter('event', 'in', `(${SOURCE_EVENTS.join(',')})`);

const remote = (query: Query) => query.eq('event', SESSION_EVENT).eq('ext_version', REMOTE_MCP_VERSION);

async function sourcesSince(from: string): Promise<SourceRow[]> {
  try {
    return [...(await sourcePages(SOURCE_COLUMNS, from, installed)), ...(await sourcePages(SOURCE_COLUMNS, from, remote))];
  } catch (error) {
    if (!MISSING_COLUMN_CODES.includes((error as { code?: string }).code ?? '')) {
      throw error;
    }

    const legacy = SOURCE_COLUMNS.replace(' host,', '');

    return withoutHost([...(await sourcePages(legacy, from, installed)), ...(await sourcePages(legacy, from, remote))]);
  }
}

export const usageRowsDb: UsageRowSource & SourceRowSource = {
  sourcesSince,
  since: (from) => pages(() => select().gte('created_at', from)),
  errorsSince: (from) => pages(() => select().gte('created_at', from).or(ERROR_FILTER)),
  excludedInstalls,
  around
};
