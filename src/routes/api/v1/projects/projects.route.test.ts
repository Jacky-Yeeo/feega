import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ call: null as unknown, qualify: vi.fn(async () => {}) }));

vi.mock('$lib/server/referrals/referrals', () => ({ qualifyReferral: mocks.qualify }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));

import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET } from './+server';
import { POST as seen } from './seen/+server';
import { POST as presence } from './[id]/presence/+server';

const ORG = 'org-1';
const PROJECT = '11111111-1111-4111-8111-111111111111';
const UNIQUE = { team_projects: ['org_id', 'repo', 'created_by', 'name'], project_presence: ['project_id', 'user_id', 'surface'] };

function seed(over: Record<string, unknown[]> = {}): FakeDb {
  return fakeDb(
    {
      profiles: [{ id: 'ada', name: 'Ada', email: 'ada@acme.test' }],
      orgs_members: [
        { org_id: ORG, user_id: 'ada', role: 'developer' },
        { org_id: 'org-2', user_id: 'ada', role: 'developer' }
      ],
      team_projects: [{ id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop', created_by: 'ada', last_opened_at: new Date().toISOString() }],
      ...over
    },
    { unique: UNIQUE }
  );
}

function as(userId: string, db: FakeDb, orgId = ORG) {
  mocks.call = { supabase: db, user: { id: userId }, orgId };
}

const post = (body: unknown) => new Request('https://oh.feega.app', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const markSeen = (body: unknown) => seen({ request: post(body) } as never);
const beat = (body: unknown, id = PROJECT) => presence({ request: post(body), params: { id } } as never);

beforeEach(() => {
  mocks.call = null;
});

describe('POST /api/v1/projects/seen', () => {
  it('answers 401 without credentials', async () => {
    expect((await markSeen({ name: 'shop' })).status).toBe(401);
  });

  it('qualifies the referral of the account that opened the editor', async () => {
    as('ada', seed());

    await markSeen({ name: 'shop' });

    expect(mocks.qualify).toHaveBeenCalledWith('ada');
  });

  it('qualifies nothing when the project is refused', async () => {
    as('ada', seed());
    mocks.qualify.mockClear();

    await markSeen('not json');

    expect(mocks.qualify).not.toHaveBeenCalled();
  });

  it('creates the project in the caller org and returns its id', async () => {
    const db = seed({ team_projects: [] });
    as('ada', db);

    const response = await markSeen({ name: 'shop', framework: 'next', repo: 'acme/shop', branch: 'main' });
    const { id } = await response.json();

    expect(response.status).toBe(200);
    expect(db.tables.team_projects).toEqual([expect.objectContaining({ id, org_id: ORG, created_by: 'ada', repo: 'acme/shop', branch: 'main' })]);
  });

  it('returns the existing project for a known repo', async () => {
    as('ada', seed());

    const { id } = await (await markSeen({ name: 'whatever', repo: 'acme/shop' })).json();

    expect(id).toBe(PROJECT);
  });

  it.each([
    ['not json', 'nope'],
    ['no name', {}],
    ['a local path as repo', { name: 'a', repo: '/Users/ada/shop' }]
  ])('answers 400 for %s', async (_label, body) => {
    const db = seed({ team_projects: [] });
    as('ada', db);

    expect((await markSeen(body)).status).toBe(400);
    expect(db.tables.team_projects).toHaveLength(0);
  });
});

describe('POST /api/v1/projects/:id/presence', () => {
  it('answers 401 without credentials', async () => {
    expect((await beat({ surface: 'local' })).status).toBe(401);
  });

  it('records the beat with the caller name', async () => {
    const db = seed();
    as('ada', db);

    const response = await beat({ surface: 'local', device: 'Ada MacBook' });

    expect(response.status).toBe(200);
    expect(db.tables.project_presence).toEqual([expect.objectContaining({ project_id: PROJECT, org_id: ORG, user_id: 'ada', user_name: 'Ada', surface: 'local', device: 'Ada MacBook' })]);
  });

  it('bumps last edited when the edited flag is set', async () => {
    const db = seed();
    as('ada', db);

    await beat({ surface: 'local', edited: true });

    expect(db.tables.team_projects[0].last_edited_by).toBe('ada');
  });

  it('answers 404 for a project of another org and writes nothing', async () => {
    const db = seed();
    as('ada', db, 'org-2');

    expect((await beat({ surface: 'cloud', edited: true })).status).toBe(404);
    expect(db.tables.project_presence ?? []).toHaveLength(0);
    expect(db.tables.team_projects[0].last_edited_by ?? null).toBeNull();
  });

  it('answers 404 for a malformed id', async () => {
    as('ada', seed());

    expect((await beat({ surface: 'local' }, '../x')).status).toBe(404);
  });

  it.each([
    ['unknown surface', { surface: 'phone' }],
    ['no surface', {}],
    ['a device over the limit', { surface: 'local', device: 'x'.repeat(500) }]
  ])('answers 400 for %s', async (_label, body) => {
    const db = seed();
    as('ada', db);

    expect((await beat(body)).status).toBe(400);
    expect(db.tables.project_presence ?? []).toHaveLength(0);
  });
});

describe('GET /api/v1/projects', () => {
  it('answers 401 without credentials', async () => {
    expect((await GET({ request: new Request('https://oh.feega.app') } as never)).status).toBe(401);
  });

  it('lists the projects of the caller org with presence', async () => {
    const db = seed({ project_presence: [{ project_id: PROJECT, org_id: ORG, user_id: 'ada', user_name: 'Ada', surface: 'local', device: 'Mac', since: new Date().toISOString(), last_seen_at: new Date().toISOString() }] });
    as('ada', db);

    const body = await (await GET({ request: new Request('https://oh.feega.app') } as never)).json();

    expect(body.projects).toHaveLength(1);
    expect(body.projects[0]).toMatchObject({ id: PROJECT, name: 'shop' });
    expect(body.projects[0].presence).toHaveLength(1);
  });
});

describe('the projects API per role, as the table says', () => {
  for (const role of ORG_ROLES) {
    it(`${role} ${can(role, OrgAction.View) ? 'lists, marks seen and beats presence' : 'gets 403 on all three'}`, async () => {
      const db = seed({ orgs_members: [{ org_id: ORG, user_id: 'ada', role }] });
      as('ada', db);
      const expected = can(role, OrgAction.View);

      expect((await GET({ request: new Request('https://oh.feega.app') } as never)).status === 403).toBe(!expected);
      expect((await markSeen({ name: 'shop', repo: 'acme/shop' })).status === 403).toBe(!expected);
      expect((await beat({ surface: 'cloud', edited: true })).status === 403).toBe(!expected);
    });
  }
});
