import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  pending: vi.fn(async () => true),
  answers: vi.fn(async () => null as unknown),
  save: vi.fn(async () => 'saved'),
  skip: vi.fn(async () => {}),
  role: vi.fn(async () => 'owner' as string | null)
}));

vi.mock('$lib/server/api/bearer-page', () => ({
  bearerOf: async (request: Request) => (request.headers.get('authorization') === 'Bearer good' ? { db: {}, user: { id: 'u1' } } : new Response('{}', { status: 401 }))
}));
vi.mock('$lib/server/onboarding/profile', () => ({
  SaveAnswers: { Saved: 'saved', Invalid: 'invalid', Unavailable: 'unavailable' },
  profilePending: mocks.pending,
  readAnswers: mocks.answers,
  saveAnswers: mocks.save,
  skipProfile: mocks.skip
}));
vi.mock('$lib/server/repos/orgs', async (orig) => ({ ...(await orig<object>()), memberRole: mocks.role }));
vi.mock('$lib/server/tenancy/entry', async (orig) => ({ ...(await orig<object>()), enterApp: vi.fn(async () => ({ orgId: 'org1' })) }));

const { GET, PUT, POST } = await import('./+server');

const call = (handler: unknown, method: string, body?: unknown, token = 'good') =>
  (handler as (e: unknown) => Promise<Response>)({
    url: new URL('https://oh.feega.app/api/v1/me/onboarding'),
    request: new Request('https://oh.feega.app/api/v1/me/onboarding', { method, headers: { authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) })
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pending.mockResolvedValue(true);
  mocks.answers.mockResolvedValue(null);
  mocks.save.mockResolvedValue('saved');
  mocks.role.mockResolvedValue('owner');
});

describe('GET /api/v1/me/onboarding', () => {
  it('says the questions are pending, with the org to invite into', async () => {
    const body = await (await call(GET, 'GET')).json();

    expect(body).toMatchObject({ pending: true, canInvite: true, orgId: 'org1', roles: ['developer'], max: 5 });
    expect(body.start.kind).toBe('editor');
  });

  it('personalizes the start and the roles from the saved answers', async () => {
    mocks.pending.mockResolvedValue(false);
    mocks.answers.mockResolvedValue({ role: 'designer', audience: 'clients', roleOther: null });

    const body = await (await call(GET, 'GET')).json();

    expect(body).toMatchObject({ pending: false, roles: ['developer', 'content_editor'] });
    expect(body.start.kind).toBe('handoff');
  });

  it('cannot invite as a viewer', async () => {
    mocks.role.mockResolvedValue('viewer');

    expect((await (await call(GET, 'GET')).json()).canInvite).toBe(false);
  });

  it('refuses a bad token', async () => {
    expect((await call(GET, 'GET', undefined, 'bad')).status).toBe(401);
  });
});

describe('PUT /api/v1/me/onboarding', () => {
  it('saves the answers and returns the personalized view', async () => {
    mocks.pending.mockResolvedValue(false);
    mocks.answers.mockResolvedValue({ role: 'designer', audience: 'clients', roleOther: null });

    const res = await call(PUT, 'PUT', { role: 'designer', audience: 'clients' });

    expect(mocks.save).toHaveBeenCalledWith({}, { userId: 'u1', orgId: 'org1' }, { role: 'designer', audience: 'clients', other: undefined });
    expect((await res.json()).start.kind).toBe('handoff');
  });

  it('refuses answers that are not on the list', async () => {
    mocks.save.mockResolvedValue('invalid');

    expect((await call(PUT, 'PUT', { role: 'x', audience: 'y' })).status).toBe(400);
  });

  it('goes on while the columns do not exist yet', async () => {
    mocks.save.mockResolvedValue('unavailable');

    expect((await call(PUT, 'PUT', { role: 'developer', audience: 'me' })).status).toBe(200);
  });
});

describe('POST /api/v1/me/onboarding', () => {
  it('records the skip', async () => {
    const res = await call(POST, 'POST', {});

    expect(mocks.skip).toHaveBeenCalledWith({}, { userId: 'u1', orgId: 'org1' });
    expect(res.status).toBe(200);
  });
});
