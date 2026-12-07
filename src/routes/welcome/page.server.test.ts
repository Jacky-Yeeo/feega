import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const tourSeen = vi.fn();
const saveTour = vi.fn();

vi.mock('$lib/server/onboarding/tour', () => ({ tourSeen, saveTour }));

const { load, actions } = await import('./+page.server');

const USER = { id: 'u1' };
const DB = { db: true };

const locals = (user: unknown) => ({ safeGetSession: async () => ({ user }), db: async () => DB });

async function redirected(run: () => unknown) {
  try {
    await run();
  } catch (error) {
    if (isRedirect(error)) {
      return { status: error.status, location: error.location };
    }
    throw error;
  }
  return null;
}

const FIRST = new URL('https://oh.feega.app/welcome');

const form = (status: string) => new Request('https://oh.feega.app/welcome?/finish', { method: 'POST', body: new URLSearchParams({ status }) });

beforeEach(() => vi.clearAllMocks());

describe('the welcome tour', () => {
  it('sends a signed-out visitor to login', async () => {
    expect(await redirected(() => (load as never as (e: unknown) => unknown)({ locals: locals(null), url: FIRST }))).toEqual({ status: 303, location: '/login' });
  });

  it('shows once: a seen tour goes straight to the dashboard', async () => {
    tourSeen.mockResolvedValue(true);

    expect(await redirected(() => (load as never as (e: unknown) => unknown)({ locals: locals(USER), url: FIRST }))).toEqual({ status: 303, location: '/app' });
  });

  it('opens a seen tour again when asked to replay it, without touching the saved status', async () => {
    tourSeen.mockResolvedValue(true);
    const event = { locals: locals(USER), url: new URL('https://oh.feega.app/welcome?replay=1') };

    expect(await (load as never as (e: unknown) => unknown)(event)).toEqual({ mode: 'replay' });
    expect(saveTour).not.toHaveBeenCalled();
  });

  it('ends a replay on the dashboard and keeps the status', async () => {
    const event = { locals: locals(USER), request: form('completed'), url: new URL('https://oh.feega.app/welcome?/finish&replay=1') };

    expect(await redirected(() => (actions.finish as never as (e: unknown) => unknown)(event))).toEqual({ status: 303, location: '/app' });
    expect(saveTour).not.toHaveBeenCalled();
  });

  it('opens for someone who has not seen it', async () => {
    tourSeen.mockResolvedValue(false);

    expect(await (load as never as (e: unknown) => unknown)({ locals: locals(USER), url: FIRST })).toEqual({ mode: 'first' });
  });

  it.each(['completed', 'dismissed'])('remembers %s and ends on the dashboard', async (status) => {
    const event = { locals: locals(USER), request: form(status), url: FIRST };

    expect(await redirected(() => (actions.finish as never as (e: unknown) => unknown)(event))).toEqual({ status: 303, location: '/app' });
    expect(saveTour).toHaveBeenCalledWith(DB, 'u1', status);
  });

  it('treats an unknown status as a skip', async () => {
    await redirected(() => (actions.finish as never as (e: unknown) => unknown)({ locals: locals(USER), request: form('x'), url: FIRST }));

    expect(saveTour).toHaveBeenCalledWith(DB, 'u1', 'dismissed');
  });
});
