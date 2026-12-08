import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { load } from './+page.server';

const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';

const run = (options: { role?: string | null; user?: { id: string } | null; project?: string }) => {
  const db = fakeDb({
    team_projects: [{ id: PROJECT, org_id: ORG, name: 'shop', repo: 'ada/shop' }],
    orgs_members: options.role ? [{ org_id: ORG, user_id: 'ada', role: options.role }] : []
  });
  const user = options.user === undefined ? { id: 'ada' } : options.user;

  return (load as never as (event: unknown) => Promise<unknown>)({
    params: { project: options.project ?? PROJECT },
    url: new URL(`https://oh.feega.app/app/env/${PROJECT}`),
    locals: { safeGetSession: async () => ({ user }), db: async () => db }
  });
};

describe('/app/env/[project] load', () => {
  it.each(['owner', 'admin'])('lets an %s change variables', async (role) => {
    expect(await run({ role })).toEqual({ project: PROJECT, name: 'shop', editor: true });
  });

  it.each(['developer', 'viewer'])('shows a %s the page without the means to change anything', async (role) => {
    expect(await run({ role })).toEqual({ project: PROJECT, name: 'shop', editor: false });
  });

  it('sends a signed-out visitor to sign in', async () => {
    await expect(run({ user: null })).rejects.toMatchObject({ status: 303 });
  });

  it('does not know a project id that is not one', async () => {
    await expect(run({ role: 'owner', project: 'nope' })).rejects.toMatchObject({ status: 404 });
  });

  it('does not know a project the caller has no role in', async () => {
    await expect(run({ role: null })).rejects.toMatchObject({ status: 404 });
  });

  it('finds the project by its repo slug and goes to its page, for the Cloud editor menu', async () => {
    await expect(run({ role: 'developer', project: 'ada--shop' })).rejects.toMatchObject({ status: 303, location: `/app/env/${PROJECT}` });
  });

  it('does not resolve a repo slug nobody on the team has', async () => {
    await expect(run({ role: 'developer', project: 'ada--other' })).rejects.toMatchObject({ status: 404 });
  });
});
