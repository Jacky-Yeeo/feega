import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import type { AuditEntry, AuditPort } from './ports';

type Failure = { message: string } | null;

type Rows = {
  insert: (row: Record<string, unknown>) => PromiseLike<{ error: Failure }>;
  delete: () => { lt: (column: string, value: string) => PromiseLike<{ error: Failure }> };
};

export type AuditTable = {
  insert: (row: Record<string, unknown>) => PromiseLike<{ error: Failure }>;
  deleteBefore: (isoDate: string) => PromiseLike<{ error: Failure }>;
};

export type AuditDbDeps = { table: () => AuditTable; now: () => number };

export const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const PURGE_EVERY_MS = 60 * 60 * 1000;
export const MAX_DETAIL_CHARS = 500;

const AUDIT_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/mcp/audit-db.ts'));
const TABLE = 'agent_actions';

const rowOf = (entry: AuditEntry) => ({ org_id: entry.orgId, user_id: entry.userId, client: entry.client, project_id: entry.projectId, tool: entry.tool, args: entry.args, result: entry.result, detail: entry.detail.slice(0, MAX_DETAIL_CHARS), duration_ms: entry.durationMs });

export function auditDbOf({ table, now }: AuditDbDeps): AuditPort {
  let purgedAt = 0;

  async function purge() {
    if (now() - purgedAt < PURGE_EVERY_MS) {
      return;
    }
    purgedAt = now();
    await table().deleteBefore(new Date(now() - RETENTION_MS).toISOString());
  }

  return {
    record: async (entry) => {
      const { error } = await table().insert(rowOf(entry));
      if (error) {
        throw new Error(`mcp audit: ${error.message}`);
      }

      await purge().catch(() => undefined);
    }
  };
}

function agentActions(): AuditTable {
  if (!AUDIT_USE) {
    throw new Error('mcp audit service-role use not declared');
  }

  const rows = (createServiceRoleDb(AUDIT_USE) as unknown as { from: (name: string) => Rows }).from(TABLE);

  return { insert: (row) => rows.insert(row), deleteBefore: (isoDate) => rows.delete().lt('created_at', isoDate) };
}

export const dbAudit: AuditPort = auditDbOf({ table: agentActions, now: Date.now });
