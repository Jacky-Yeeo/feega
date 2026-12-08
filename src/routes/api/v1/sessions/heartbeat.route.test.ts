import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { POST } from './[id]/heartbeat/+server';

const ORG = 'org-1';
const SID = 'abcdefghij';
const FUTURE = new Date(Date.now() + 3_600_000).toISOString();
const PAST = new Date(Date.now() - 3_600_000).toISOString();

function seed(over: Record<string, unknown> = {}): FakeDb {
  return fakeDb({
    orgs_members: [
      { org_id: ORG, user_id: 'host-1', role: 'owner' },
      { org_id: ORG, user_id: 'ada', role: 'developer' }
    ],
    share_sessions: [{ id: SID, org_id: ORG, host_user_id: 'host-1', visitor_role: 'editor', visibility: 'link', status: 'live', expires_at: FUTURE, last_seen_at: null, ...over }]
  });
}

function as(userId: string, db: FakeDb) {
  mocks.call = { supabase: db, user: { id: userId }, orgId: ORG };
}

const beat = (id = SID) => POST({ request: new Request('https://oh.feega.app', { method: 'POST' }), params: { id } } as never);

beforeEach(() => {
  mocks.call = null;
});

describe('POST /api/v1/sessions/:id/heartbeat', () => {
  it('answers 401 without credentials', async () => {
    expect((await beat()).status).toBe(401);
  });

  it('stamps last_seen_at when the host calls', async () => {
    const db = seed();
    as('host-1', db);

    const before = Date.now();
    const response = await beat();

    expect(response.status).toBe(200);
    expect(new Date(db.tables.share_sessions[0].last_seen_at as string).getTime()).toBeGreaterThanOrEqual(before);
  });

  it('keeps a live link running for a host whose org is not subscribed', async () => {
    const db = seed();
    as('host-1', db);

    expect((await beat()).status).toBe(200);
    expect(db.tables.share_sessions[0].status).toBe('live');
  });

  it('refuses another user with 403 and leaves the session untouched', async () => {
    const db = seed();
    as('ada', db);

    expect((await beat()).status).toBe(403);
    expect(db.tables.share_sessions[0].last_seen_at).toBeNull();
  });

  it('answers 409 for a closed session', async () => {
    as('host-1', seed({ status: 'closed' }));

    expect((await beat()).status).toBe(409);
  });

  it('answers 409 for an expired session', async () => {
    as('host-1', seed({ expires_at: PAST }));

    expect((await beat()).status).toBe(409);
  });

  it('answers 404 for a malformed id', async () => {
    as('host-1', seed());

    expect((await beat('../x')).status).toBe(404);
  });
});
