import { describe, expect, it } from 'vitest';
import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { mayBill } from './org-billing';

const dbWith = (role: string) => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role } }) }) }) }) }) }) as never;

describe('who reaches the payment pages', () => {
  for (const role of ORG_ROLES) {
    it(`${role} ${can(role, OrgAction.Billing) ? 'does' : 'does not'}`, async () => {
      expect(await mayBill(dbWith(role), 'org-1', 'u1')).toBe(can(role, OrgAction.Billing));
    });
  }
});
