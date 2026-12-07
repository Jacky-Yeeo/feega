import { describe, expect, it, vi } from 'vitest';
import { MAX_DETAIL_CHARS, PURGE_EVERY_MS, RETENTION_MS, auditDbOf, type AuditTable } from './audit-db';
import { AuditResult, type AuditEntry } from './ports';

const ENTRY: AuditEntry = { orgId: 'org', userId: 'u1', client: 'Claude', projectId: 'p1', tool: 'feega_edit_file', args: { path: 'a.ts' }, result: AuditResult.Ok, detail: '', durationMs: 120 };
const NOW = 1_800_000_000_000;

const rig = () => {
  const table: AuditTable = { insert: vi.fn(async () => ({ error: null })), deleteBefore: vi.fn(async () => ({ error: null })) };
  let clock = NOW;

  return { table, audit: auditDbOf({ table: () => table, now: () => clock }), tick: (ms: number) => (clock += ms) };
};

describe('auditDbOf', () => {
  it('writes the entry as a row of agent_actions', async () => {
    const { audit, table } = rig();

    await audit.record(ENTRY);

    expect(table.insert).toHaveBeenCalledWith({ org_id: 'org', user_id: 'u1', client: 'Claude', project_id: 'p1', tool: 'feega_edit_file', args: { path: 'a.ts' }, result: 'ok', detail: '', duration_ms: 120 });
  });

  it('cuts a long reason to what the column takes', async () => {
    const { audit, table } = rig();

    await audit.record({ ...ENTRY, detail: 'x'.repeat(MAX_DETAIL_CHARS + 50) });

    expect((table.insert as ReturnType<typeof vi.fn>).mock.calls[0][0].detail).toHaveLength(MAX_DETAIL_CHARS);
  });

  it('fails when the row cannot be written, so the caller knows', async () => {
    const { audit, table } = rig();
    table.insert = vi.fn(async () => ({ error: { message: 'rls' } }));

    await expect(audit.record(ENTRY)).rejects.toThrow(/rls/);
  });

  it('forgets the rows older than thirty days', async () => {
    const { audit, table } = rig();

    await audit.record(ENTRY);

    expect(table.deleteBefore).toHaveBeenCalledWith(new Date(NOW - RETENTION_MS).toISOString());
    expect(RETENTION_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('purges at most once an hour', async () => {
    const { audit, table, tick } = rig();

    await audit.record(ENTRY);
    await audit.record(ENTRY);
    tick(PURGE_EVERY_MS + 1);
    await audit.record(ENTRY);

    expect(table.deleteBefore).toHaveBeenCalledTimes(2);
  });

  it('does not fail the record when the purge fails', async () => {
    const { audit, table } = rig();
    table.deleteBefore = vi.fn(async () => Promise.reject(new Error('timeout')));

    await expect(audit.record(ENTRY)).resolves.toBeUndefined();
  });
});
