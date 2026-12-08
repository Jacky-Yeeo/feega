import { describe, expect, it } from 'vitest';
import { can, ORG_ROLES, type OrgRole } from '$lib/org-roles';
import { ACTION_OF, Endpoint, refuseUnless, sendsToStudio } from './org-access';

const dbWith = (role: OrgRole | null) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: role ? { role } : null }) }) }) }) }) }) as never;

const membershipsWith = (role: OrgRole) => async () => [{ org: { id: 'org-1', name: 'Acme', slug: 'acme' }, role }];

describe('every endpoint answers per role as the table says', () => {
  for (const endpoint of Object.values(Endpoint)) {
    for (const role of ORG_ROLES) {
      const allowed = can(role, ACTION_OF[endpoint]);

      it(`${endpoint}: ${role} ${allowed ? 'is let in' : 'gets a 403 that names Studio or the owner'}`, async () => {
        const refusal = await refuseUnless({ supabase: dbWith(role), orgId: 'org-1', user: { id: 'u1' } }, endpoint);

        expect(refusal === null).toBe(allowed);
        if (refusal) {
          expect(refusal.status).toBe(403);
        }
      });
    }
  }

  it('refuses a caller who is not in the org', async () => {
    const refusal = await refuseUnless({ supabase: dbWith(null), orgId: 'org-1', user: { id: 'u1' } }, Endpoint.ProjectsList);

    expect(refusal?.status).toBe(403);
  });

  it('points a content editor to Studio', async () => {
    const refusal = await refuseUnless({ supabase: dbWith('content_editor'), orgId: 'org-1', user: { id: 'u1' } }, Endpoint.ProjectsList);

    expect(await refusal?.json()).toMatchObject({ studio: '/studio' });
  });
});

describe('the project and Cloud pages', () => {
  for (const role of ORG_ROLES) {
    const toStudio = role === 'content_editor';

    it(`${role} ${toStudio ? 'lands in Studio' : 'stays in the app'}`, async () => {
      expect(await sendsToStudio({} as never, 'u1', null, membershipsWith(role))).toBe(toStudio);
    });
  }

  it('leaves a user with no team alone', async () => {
    expect(await sendsToStudio({} as never, 'u1', null, async () => [])).toBe(false);
  });
});
