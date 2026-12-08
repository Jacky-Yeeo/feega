import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import type { OrgRole } from '$lib/org-roles';

const team = vi.hoisted(() => ({ role: 'content_editor' as string, memberships: 0 }));

vi.mock('$lib/server/repos/orgs', async (original) => ({
  ...(await original<object>()),
  listMemberships: async () => (team.memberships++, [{ org: { id: 'org-1', name: 'Acme', slug: 'acme' }, role: team.role }])
}));
vi.mock('$lib/server/onboarding/onboarding', () => ({ onboardingPathFor: async () => null }));
vi.mock('$lib/server/onboarding/tour', () => ({ tourSeen: async () => true }));

const { load } = await import('./+layout.server');

async function where(path: string, role: OrgRole): Promise<string | null> {
  team.role = role;
  try {
    await (load as any)({ url: new URL(`https://oh.feega.app${path}`), cookies: { get: () => undefined }, locals: { safeGetSession: async () => ({ user: { id: 'u1' } }), db: async () => ({}) } });
  } catch (error) {
    return isRedirect(error) ? error.location : Promise.reject(error);
  }

  return null;
}

beforeEach(() => void (team.memberships = 0));

describe('the dashboard for a content editor', () => {
  it.each(['/app', '/app/studios', '/app/settings/profile'])('sends a content editor from %s to Studio, with the real role table', async (path) => {
    expect(await where(path, 'content_editor' as OrgRole)).toBe('/studio');
    expect(team.memberships).toBe(1);
  });

  it.each(['owner', 'admin', 'developer', 'viewer'])('keeps a %s in the dashboard', async (role) => {
    expect(await where('/app', role as OrgRole)).toBeNull();
  });
});
