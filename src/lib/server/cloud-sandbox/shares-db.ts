import type { SupabaseClient } from '@supabase/supabase-js';
import { isFresh } from '$lib/cloud/links';
import { visitorOrigin } from '$lib/server/cloud/hosts';
import { sessionById, startSession, Visibility, type SessionRow } from '$lib/server/cloud/sessions';
import { Audience, signToken } from '$lib/server/cloud/token';
import type { SharePort } from './service';

const MS_PER_SECOND = 1000;
const LIVE = 'live';
const CLOSED = 'closed';

export type RelayClose = (session: SessionRow, now: Date) => Promise<void>;

export function sharesDb(db: SupabaseClient, secret: string, closeRelay: RelayClose): SharePort {
  return {
    async fresh(projectId, nowMs) {
      const { data } = await db.from('share_sessions').select('id, last_seen_at, expires_at').eq('team_project_id', projectId).eq('status', LIVE).gte('expires_at', new Date(nowMs).toISOString());
      const live = ((data ?? []) as { id: string; last_seen_at: string | null }[]).find((row) => isFresh(row.last_seen_at, new Date(nowMs)));

      return live?.id ?? null;
    },

    async visitors(sid, exceptUserId) {
      const { data } = await db.from('share_members').select('user_id').eq('session_id', sid).neq('user_id', exceptUserId).is('removed_at', null);

      return (data ?? []).length;
    },

    async session(sid) {
      const row = await sessionById(db, sid);

      return row ? { sid: row.id, url: visitorOrigin(row.id), expiresAtMs: Date.parse(row.expires_at), ended: row.status !== LIVE } : null;
    },

    async start({ orgId, hostId, projectName, projectId }, nowMs) {
      const row = await startSession(db, { orgId, hostId, projectName, visitorRole: 'editor', visibility: Visibility.Org, teamProjectId: projectId, now: new Date(nowMs) });

      return { sid: row.id, url: visitorOrigin(row.id), expiresAtMs: Date.parse(row.expires_at), ended: false };
    },

    async touch(sid, nowMs) {
      await db.from('share_sessions').update({ last_seen_at: new Date(nowMs).toISOString() }).eq('id', sid);
    },

    async close(sid, nowMs) {
      const now = new Date(nowMs);
      const { error } = await db.from('share_sessions').update({ status: CLOSED, closed_at: now.toISOString() }).eq('id', sid).eq('status', LIVE);
      if (error) {
        throw new Error(`sandbox share: ${error.message}`);
      }

      const row = await sessionById(db, sid);
      if (row) {
        await closeRelay(row, now).catch(() => undefined);
      }
    },

    hostToken: ({ sid, orgId, hostId, expMs }) => signToken({ sid, role: 'host', sub: hostId, org: orgId, exp: Math.floor(expMs / MS_PER_SECOND), aud: Audience.Host }, secret)
  };
}
