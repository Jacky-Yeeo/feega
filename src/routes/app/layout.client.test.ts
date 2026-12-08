import { describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const bootstrap = vi.hoisted(() => ({ role: 'owner' }));

vi.mock('$lib/dashboard/api', () => ({ loadBootstrap: async () => ({ shell: { org: { id: 'org-1', role: bootstrap.role } } }) }));

import { load } from './+layout';

const run = async (role: string) => {
  bootstrap.role = role;
  try {
    return await (load as any)({ depends: () => undefined });
  } catch (error) {
    return isRedirect(error) ? error.location : Promise.reject(error);
  }
};

describe('app layout', () => {
  it('sends a client to Studio: the dashboard is for the team', async () => {
    expect(await run('content_editor')).toBe('/studio');
  });

  it('lets the team in', async () => {
    for (const role of ['owner', 'admin', 'developer', 'viewer']) {
      expect(await run(role)).toMatchObject({ org: { role } });
    }
  });
});
