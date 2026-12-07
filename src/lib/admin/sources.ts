import { OTHER_SOURCE, labelOf } from '../../../inspect/src/sources';
import { AGENT_EVENTS, EDITOR_EVENTS, agentOnlyInstalls } from './agent-only';

export type SourceRow = {
  install_id: string;
  session_id: string | null;
  created_at: string;
  event: string;
  editor: string | null;
  host: string | null;
  launched_by: string | null;
  agent: string | null;
  ci: boolean | null;
};

export type SourceLine = { id: string; label: string; installs: number; active: number; activated: number; share: number; rate: number | null };
export type ClientLine = { id: string; label: string; sessions: number; share: number };

export const SOURCE_EVENTS = ['install', 'opened', 'session_start', 'first_edit', 'mcp_session', ...AGENT_EVENTS, ...EDITOR_EVENTS] as const;

const PERCENT = 100;
const TERMINAL_EDITORS = ['npx', 'desktop'];
const ACTIVE_EVENTS = ['opened', 'session_start'];
const INSTALL_EVENT = 'install';
const FIRST_EDIT_EVENT = 'first_edit';
const SESSION_EVENT = 'mcp_session';

type Range = { from: string; to: string };
type KeyOf = (row: SourceRow) => string | null;

const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * PERCENT));

const dayOf = (row: SourceRow) => row.created_at.slice(0, 10);

const isTerminal = (row: SourceRow) => TERMINAL_EDITORS.includes(row.editor ?? '');

const hostKey: KeyOf = (row) => (isTerminal(row) ? null : (row.host ?? row.editor ?? OTHER_SOURCE));

const launcherKey: KeyOf = (row) => (isTerminal(row) ? row.launched_by : null);

function keysOf(rows: SourceRow[], keyOf: KeyOf) {
  const keys = new Map<string, string>();

  for (const row of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const key = keyOf(row);

    if (key) {
      keys.set(row.install_id, key);
    }
  }

  return keys;
}

const installsWith = (rows: SourceRow[], events: readonly string[]) => new Set(rows.filter((row) => events.includes(row.event)).map((row) => row.install_id));

function linesOf(rows: SourceRow[], keyOf: KeyOf): SourceLine[] {
  const keys = keysOf(rows, keyOf);
  const born = installsWith(rows, [INSTALL_EVENT]);
  const agentOnly = agentOnlyInstalls(rows);
  const active = new Set([...installsWith(rows, ACTIVE_EVENTS)].filter((id) => !agentOnly.has(id)));
  const edited = installsWith(rows, [FIRST_EDIT_EVENT]);
  const total = [...keys.keys()].filter((id) => born.has(id)).length;
  const counts = new Map<string, { installs: number; active: number; activated: number }>();

  for (const [install, key] of keys) {
    const count = counts.get(key) ?? { installs: 0, active: 0, activated: 0 };

    count.installs += born.has(install) ? 1 : 0;
    count.active += active.has(install) ? 1 : 0;
    count.activated += born.has(install) && edited.has(install) ? 1 : 0;
    counts.set(key, count);
  }

  return [...counts]
    .filter(([, count]) => count.installs > 0 || count.active > 0)
    .map(([id, count]) => ({ id, label: labelOf(id), ...count, share: percent(count.installs, total), rate: count.installs === 0 ? null : percent(count.activated, count.installs) }))
    .sort((a, b) => b.installs - a.installs || b.active - a.active || a.id.localeCompare(b.id));
}

function clientsOf(rows: SourceRow[]): ClientLine[] {
  const sessions = rows.filter((row) => row.event === SESSION_EVENT);
  const counts = new Map<string, number>();

  for (const row of sessions) {
    const id = row.agent ?? OTHER_SOURCE;

    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  return [...counts]
    .map(([id, count]) => ({ id, label: labelOf(id), sessions: count, share: percent(count, sessions.length) }))
    .sort((a, b) => b.sessions - a.sessions || a.id.localeCompare(b.id));
}

const launchesOf = (rows: SourceRow[]) => new Set(rows.filter((row) => AGENT_EVENTS.includes(row.event)).map((row) => row.session_id ?? row.install_id)).size;

export function buildSources(rows: SourceRow[], range: Range) {
  const inRange = rows.filter((row) => dayOf(row) >= range.from && dayOf(row) <= range.to);
  const hosts = linesOf(inRange, hostKey);
  const launchers = linesOf(inRange, launcherKey);
  const clients = clientsOf(inRange);

  return {
    hosts,
    launchers,
    clients,
    installs: hosts.reduce((sum, line) => sum + line.installs, 0) + launchers.reduce((sum, line) => sum + line.installs, 0),
    sessions: clients.reduce((sum, line) => sum + line.sessions, 0),
    launches: launchesOf(inRange)
  };
}
