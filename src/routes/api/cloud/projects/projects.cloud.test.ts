import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, authorizations: [] as (string | null)[] }));

vi.mock('$lib/server/cloud-vm/call', () => ({
  cloudRoute: (handler: (call: unknown, url: URL, body: Record<string, unknown>) => Response | Promise<Response>) => async (event: { request: Request }) =>
    handler({ sessionToken: 'jwt-ada', userId: 'ada' }, new URL(event.request.url), await event.request.json().catch(() => ({})))
}));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async (request: Request) => {
    mocks.authorizations.push(request.headers.get('authorization'));

    return { call: { supabase: mocks.db, user: { id: 'ada' }, orgId: 'org-1' } };
  }
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { POST as seen } from './seen/+server';
import { POST as presence } from './[id]/presence/+server';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const UNIQUE = { team_projects: ['org_id', 'repo', 'created_by', 'name'], project_presence: ['project_id', 'user_id', 'surface'] };

const post = (body: unknown) => new Request('https://oh.feega.app/api/cloud/projects', { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  mocks.authorizations.length = 0;
  mocks.db = fakeDb({ profiles: [{ id: 'ada', name: 'Ada', email: 'a@x.co' }], orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }] }, { unique: UNIQUE });
});

describe('browser editor project routes', () => {
  it('reports the project through the same handler, as the signed-in user', async () => {
    const response = await seen({ request: post({ name: 'shop', repo: 'acme/shop', branch: 'main' }) } as never);
    const { id } = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.authorizations).toEqual(['Bearer jwt-ada']);
    expect((mocks.db as { tables: Record<string, unknown[]> }).tables.team_projects).toEqual([expect.objectContaining({ id, org_id: 'org-1', created_by: 'ada', repo: 'acme/shop' })]);
  });

  it('beats presence on the cloud surface', async () => {
    const { id } = await (await seen({ request: post({ name: 'shop', repo: 'acme/shop' }) } as never)).json();

    const response = await presence({ request: post({ surface: 'cloud', device: null, edited: true }), params: { id } } as never);

    expect(response.status).toBe(200);
    expect((mocks.db as { tables: Record<string, unknown[]> }).tables.project_presence).toEqual([expect.objectContaining({ project_id: id, surface: 'cloud', user_id: 'ada' })]);
  });

  it('keeps the validation of the API: a local path as repo is a 400', async () => {
    const response = await seen({ request: post({ name: 'shop', repo: '/Users/ada/shop' }) } as never);

    expect(response.status).toBe(400);
  });

  it('answers 404 for a project that is not in the org', async () => {
    const response = await presence({ request: post({ surface: 'cloud' }), params: { id: PROJECT } } as never);

    expect(response.status).toBe(404);
  });
});
