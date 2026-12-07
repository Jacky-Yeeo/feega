import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AGENT_EVENTS, EDITOR_EVENTS } from './agent-only';

const MIGRATION = 'supabase/migrations/20261207150000_admin_editor_events.sql';

const listAfter = (sql: string, marker: string) => [...sql.slice(sql.indexOf(marker)).match(/in \(([^)]*)\)/)![1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);

describe('agent-only definition', () => {
  const sql = readFileSync(MIGRATION, 'utf8');
  const fn = sql.slice(sql.indexOf('admin_agent_only_installs()'));

  it('uses the agent events of the code', () => {
    expect(listAfter(fn, 'select install_id')).toEqual([...AGENT_EVENTS]);
  });

  it('uses the editor events of the code', () => {
    expect(listAfter(fn, 'except')).toEqual([...EDITOR_EVENTS]);
  });
});
