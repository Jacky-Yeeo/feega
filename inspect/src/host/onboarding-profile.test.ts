import { describe, expect, it, vi } from 'vitest';
import { startFor } from '../../../src/lib/onboarding/profile';
import { profileHost, type InviteResult, type ProfileApi, type ProfileView } from './onboarding-profile';

const view = (over: Partial<ProfileView> = {}): ProfileView => ({ pending: true, orgId: 'org1', canInvite: true, roles: ['developer', 'content_editor'], start: startFor(null), max: 5, ...over });

function setup(over: { signedIn?: boolean; api?: Partial<ProfileApi>; noApi?: boolean } = {}) {
  const shown: (ProfileView | null)[] = [];
  const invited: InviteResult[][] = [];
  const api: ProfileApi = {
    onboarding: vi.fn(async () => view()),
    answerOnboarding: vi.fn(async () => view({ pending: false })),
    skipOnboarding: vi.fn(async () => view({ pending: false })),
    inviteTeam: vi.fn(async (_org, email) => ({ email, ok: true })),
    ...over.api
  };
  const host = profileHost({
    api: over.noApi ? undefined : api,
    signedIn: async () => over.signedIn ?? true,
    shown: (next) => void shown.push(next),
    invited: (results) => void invited.push(results)
  });

  return { host, shown, invited, api };
}

describe('profileHost.show', () => {
  it('shows the view to a signed-in account', async () => {
    const { host, shown } = setup();

    await host.show();

    expect(shown).toEqual([view()]);
  });

  it('shows nothing to a signed-out editor, and does not ask the server', async () => {
    const { host, shown, api } = setup({ signedIn: false });

    await host.show();

    expect(shown).toEqual([null]);
    expect(api.onboarding).not.toHaveBeenCalled();
  });

  it('shows nothing when the server fails or has no such endpoint', async () => {
    const failing = setup({ api: { onboarding: async () => Promise.reject(new Error('down')) } });
    const missing = setup({ noApi: true });

    await failing.host.show();
    await missing.host.show();

    expect(failing.shown).toEqual([null]);
    expect(missing.shown).toEqual([null]);
  });
});

describe('profileHost answers', () => {
  it('sends the answers and shows the personalized view', async () => {
    const { host, shown, api } = setup();

    await host.answer({ role: 'designer', audience: 'clients' });

    expect(api.answerOnboarding).toHaveBeenCalledWith({ role: 'designer', audience: 'clients', other: undefined });
    expect(shown.at(-1)?.pending).toBe(false);
  });

  it('records a skip', async () => {
    const { host, api, shown } = setup();

    await host.skip();

    expect(api.skipOnboarding).toHaveBeenCalledOnce();
    expect(shown.at(-1)?.pending).toBe(false);
  });
});

describe('profileHost.invite', () => {
  it('invites each address once, up to the limit, with an allowed role', async () => {
    const { host, invited, api } = setup();
    await host.show();

    await host.invite({ emails: 'a@x.co, A@x.co b@x.co c@x.co d@x.co e@x.co f@x.co', role: 'content_editor' });

    expect(api.inviteTeam).toHaveBeenCalledTimes(5);
    expect(api.inviteTeam).toHaveBeenCalledWith('org1', 'b@x.co', 'content_editor');
    expect(invited[0].every((result) => result.ok)).toBe(true);
  });

  it('falls back to developer for a role the answers do not offer', async () => {
    const { host, api } = setup();
    await host.show();

    await host.invite({ emails: 'a@x.co', role: 'admin' });

    expect(api.inviteTeam).toHaveBeenCalledWith('org1', 'a@x.co', 'developer');
  });

  it('reports a refused address and goes on with the next', async () => {
    const inviteTeam = vi.fn(async (_org: string, email: string): Promise<InviteResult> => {
      if (email === 'a@x.co') {
        throw new Error('Free teams have 1 editor.');
      }
      return { email, ok: true };
    });
    const { host, invited } = setup({ api: { inviteTeam } });
    await host.show();

    await host.invite({ emails: 'a@x.co b@x.co', role: 'developer' });

    expect(invited[0]).toEqual([
      { email: 'a@x.co', ok: false, message: 'Free teams have 1 editor.' },
      { email: 'b@x.co', ok: true }
    ]);
  });

  it('invites nobody before the view is known or when the account cannot invite', async () => {
    const early = setup();
    const viewer = setup({ api: { onboarding: async () => view({ canInvite: false }) } });
    await viewer.host.show();

    await early.host.invite({ emails: 'a@x.co', role: 'developer' });
    await viewer.host.invite({ emails: 'a@x.co', role: 'developer' });

    expect(early.api.inviteTeam).not.toHaveBeenCalled();
    expect(viewer.api.inviteTeam).not.toHaveBeenCalled();
  });
});
