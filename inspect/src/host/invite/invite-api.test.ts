import { describe, expect, it } from 'vitest';
import { inviteApi } from './invite-api';
import { Problem, InviteProblem } from './invite-problems';

function recorder(answers: Record<string, unknown> = {}) {
  const sent: { verb: string; path: string; body?: unknown }[] = [];
  const call = async (verb: string, path: string, body?: unknown) => {
    sent.push({ verb, path, body });
    const answer = answers[`${verb} ${path}`];
    if (answer instanceof Error) {
      throw answer;
    }

    return answer ?? {};
  };

  return { sent, api: inviteApi(call as never, 'https://oh.feega.app') };
}

describe('inviteApi', () => {
  it('invites with the content editor role', async () => {
    const { api, sent } = recorder({ 'POST /orgs/o1/team': { email_sent: true } });

    expect(await api.invite('o1', 'bea@client.com')).toEqual({ emailSent: true });
    expect(sent[0].body).toEqual({ op: 'invite', email: 'bea@client.com', role: 'content_editor' });
  });

  it('treats an existing invite as already sent', async () => {
    const { api } = recorder({ 'POST /orgs/o1/team': Object.assign(new Error('already_invited'), { status: 409 }) });

    expect(await api.invite('o1', 'bea@client.com')).toEqual({ emailSent: true });
  });

  it('reports an invite whose email failed', async () => {
    expect(await recorder({ 'POST /orgs/o1/team': { email_sent: false } }).api.invite('o1', 'a@b.com')).toEqual({ emailSent: false });
  });

  it('builds the Studio link from the site host', () => {
    expect(recorder().api.studioUrl('https://client.com')).toBe('https://oh.feega.app/studio/client.com');
  });

  it('reads the team status, and sends keys for the site origin', async () => {
    const { api, sent } = recorder({ 'GET /site-edit/invite-status': { ok: true, orgId: 'o1', role: 'admin', github: true } });

    expect(await api.status()).toEqual({ orgId: 'o1', role: 'admin', github: true });
    await api.putKeys('https://client.com', [{ key: 'A', value: 'b' }]);
    expect(sent[1]).toEqual({ verb: 'PUT', path: '/site-edit/invite-keys', body: { origin: 'https://client.com', vars: [{ key: 'A', value: 'b' }] } });
  });

  it.each([
    [{ status: 404 }, Problem.NotAvailable],
    [{ status: 401 }, Problem.SignedOut],
    [{ status: 503 }, Problem.Unreachable],
    [{ failure: 'not-signed-in' }, Problem.SignedOut],
    [new TypeError('fetch failed'), Problem.Unreachable]
  ])('turns %j into a typed problem', async (failure, problem) => {
    const error = failure instanceof Error ? failure : Object.assign(new Error('raw'), failure);
    const { api } = recorder({ 'GET /site-edit/invite-status': error });

    await expect(api.status()).rejects.toMatchObject({ problem });
    await expect(api.status()).rejects.toBeInstanceOf(InviteProblem);
  });

  it('keeps other failures as they are', async () => {
    const { api } = recorder({ 'GET /site-edit/invite-status': Object.assign(new Error('forbidden'), { status: 403 }) });

    await expect(api.status()).rejects.toThrow('forbidden');
  });
});
