import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ role: 'owner' }));

vi.mock('$lib/server/repos/orgs', () => ({
  listMemberships: async () => [{ role: mocks.role, org: { id: 'org-1', name: 'Acme', slug: 'acme' } }]
}));

import { ORG_ROLES, OrgAction, can, type OrgRole } from '$lib/org-roles';
import { teamOrgOf } from './team-access';

const event = { locals: { db: async () => ({}) }, cookies: { get: () => undefined } } as never;

describe('teamOrgOf', () => {
  it.each(ORG_ROLES.map((role) => [role] as [OrgRole]))('lets %s manage the team GitHub only when the role table says so', async (role) => {
    mocks.role = role;

    expect(await teamOrgOf(event, 'user-1', OrgAction.ManageGithub)).toBe(can(role, OrgAction.ManageGithub) ? 'org-1' : null);
  });

  it('answers null without a database', async () => {
    expect(await teamOrgOf({ locals: { db: async () => null }, cookies: { get: () => undefined } } as never, 'user-1', OrgAction.ManageGithub)).toBeNull();
  });
});
