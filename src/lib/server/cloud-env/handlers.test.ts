import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, signedOut: false }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () =>
    mocks.signedOut
      ? { error: new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }) }
      : { call: { supabase: mocks.db, user: { id: 'ada' }, orgId: 'org-1' } }
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { deleteHandler, listHandler, putHandler } from './handlers';
import { MASK } from './store';

const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OTHER_PROJECT = '44444444-4444-4444-8444-444444444444';
const ENV = { CLOUD_ENV_KEY: randomBytes(32).toString('base64') };
const UNIQUE = { cloud_project_env: ['project_id', 'key'] };

function world(role: string | null, env: Record<string, string | undefined> = ENV) {
  mocks.db = fakeDb(
    {
      team_projects: [
        { id: PROJECT, org_id: ORG, name: 'shop' },
        { id: OTHER_PROJECT, org_id: OTHER_ORG, name: 'theirs' }
      ],
      orgs_members: role ? [{ org_id: ORG, user_id: 'ada', role }] : []
    },
    { unique: UNIQUE }
  );

  return { env, table: () => (mocks.db as { tables: Record<string, Record<string, unknown>[]> }).tables.cloud_project_env ?? [] };
}

const put = (vars: unknown) => new Request('https://oh.feega.app/x', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vars }) });
const get = (query = '') => new Request(`https://oh.feega.app/x${query}`);
const del = (key: string) => new Request(`https://oh.feega.app/x?key=${key}`, { method: 'DELETE' });

beforeEach(() => {
  mocks.signedOut = false;
});

describe('env vars: who may touch them', () => {
  it.each(['owner', 'admin', 'member'])('a %s can write and read', async (role) => {
    const { env } = world(role);

    expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).status).toBe(200);
    expect((await listHandler(get(), PROJECT, env)).status).toBe(200);
  });

  it('a viewer cannot read', async () => {
    const { env } = world('viewer');

    expect((await listHandler(get(), PROJECT, env)).status).toBe(403);
  });

  it('a viewer cannot write', async () => {
    const { env, table } = world('viewer');

    expect((await putHandler(put([{ key: 'A', value: '1' }]), PROJECT, env)).status).toBe(403);
    expect(table()).toEqual([]);
  });

  it('a viewer cannot delete', async () => {
    const { env } = world('viewer');

    expect((await deleteHandler(del('A'), PROJECT, env)).status).toBe(403);
  });

  it('a stranger to the org cannot read', async () => {
    const { env } = world(null);

    expect((await listHandler(get(), PROJECT, env)).status).toBe(403);
  });

  it('a project of an org the caller is not in is refused', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), OTHER_PROJECT, env)).status).toBe(403);
  });

  it('an unknown project is not found', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), '55555555-5555-4555-8555-555555555555', env)).status).toBe(404);
  });

  it('a bad project id is not found', async () => {
    const { env } = world('owner');

    expect((await listHandler(get(), 'nope', env)).status).toBe(404);
  });

  it('refuses a signed-out caller', async () => {
    const { env } = world('owner');
    mocks.signedOut = true;

    expect((await listHandler(get(), PROJECT, env)).status).toBe(401);
  });

  it('is unavailable without a sealing key', async () => {
    const { env } = world('owner', {});

    expect((await listHandler(get(), PROJECT, env)).status).toBe(503);
  });
});

describe('env vars: what is stored and shown', () => {
  it('stores ciphertext, never the value', async () => {
    const { env, table } = world('member');

    await putHandler(put([{ key: 'DATABASE_URL', value: 'postgres://secret-host/db' }]), PROJECT, env);

    expect(table()).toHaveLength(1);
    expect(JSON.stringify(table())).not.toContain('secret-host');
    expect(table()[0]).toMatchObject({ org_id: ORG, project_id: PROJECT, key: 'DATABASE_URL', created_by: 'ada' });
  });

  it('lists names with a mask and never the value', async () => {
    const { env } = world('member');
    await putHandler(put([{ key: 'RESEND_API_KEY', value: 're_abcdef123456' }]), PROJECT, env);

    const response = await listHandler(get(), PROJECT, env);
    const text = await response.text();

    expect(text).not.toContain('re_abcdef');
    expect(JSON.parse(text).vars).toEqual([{ key: 'RESEND_API_KEY', masked: MASK, updatedAt: expect.any(String) }]);
  });

  it('masks the same way whatever the value length', async () => {
    const { env } = world('member');
    await putHandler(put([{ key: 'A', value: 'x' }, { key: 'B', value: 'y'.repeat(500) }]), PROJECT, env);

    const { vars } = await (await listHandler(get(), PROJECT, env)).json();

    expect(vars.map((one: { masked: string }) => one.masked)).toEqual([MASK, MASK]);
  });

  it('reveals one value on request', async () => {
    const { env } = world('member');
    await putHandler(put([{ key: 'A', value: 'one' }, { key: 'B', value: 'two' }]), PROJECT, env);

    const body = await (await listHandler(get('?reveal=B'), PROJECT, env)).json();

    expect(body).toEqual({ key: 'B', value: 'two' });
  });

  it('does not reveal a name that is not set', async () => {
    const { env } = world('member');

    expect((await listHandler(get('?reveal=NOPE'), PROJECT, env)).status).toBe(404);
  });

  it('updates a name in place', async () => {
    const { env, table } = world('member');
    await putHandler(put([{ key: 'A', value: 'old' }]), PROJECT, env);
    await putHandler(put([{ key: 'A', value: 'new' }]), PROJECT, env);

    expect(table()).toHaveLength(1);
    expect(await (await listHandler(get('?reveal=A'), PROJECT, env)).json()).toEqual({ key: 'A', value: 'new' });
  });

  it('deletes a name', async () => {
    const { env, table } = world('member');
    await putHandler(put([{ key: 'A', value: '1' }, { key: 'B', value: '2' }]), PROJECT, env);

    expect((await deleteHandler(del('A'), PROJECT, env)).status).toBe(200);
    expect(table().map((row) => row.key)).toEqual(['B']);
  });

  it('refuses a bad name with the reason', async () => {
    const { env, table } = world('member');

    const response = await putHandler(put([{ key: 'lower', value: '1' }]), PROJECT, env);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'bad_name', key: 'lower' });
    expect(table()).toEqual([]);
  });

  it('refuses a reserved name', async () => {
    const { env } = world('member');

    expect((await putHandler(put([{ key: 'FEEGA_SHARE_HOST_TOKEN', value: '1' }]), PROJECT, env)).status).toBe(400);
  });

  it('keeps the value out of a refusal', async () => {
    const { env } = world('member');

    const response = await putHandler(put([{ key: 'lower', value: 'top-secret-value' }]), PROJECT, env);

    expect(await response.text()).not.toContain('top-secret-value');
  });

  it('refuses a body that is not json', async () => {
    const { env } = world('member');

    const response = await putHandler(new Request('https://oh.feega.app/x', { method: 'PUT', body: 'not json' }), PROJECT, env);

    expect(response.status).toBe(400);
  });

  it('refuses more variables than the cap across the project', async () => {
    const { env } = world('member');
    await putHandler(put(Array.from({ length: 100 }, (_, i) => ({ key: `K${i}`, value: 'x' }))), PROJECT, env);

    expect((await putHandler(put([{ key: 'ONE_MORE', value: 'x' }]), PROJECT, env)).status).toBe(400);
  });
});
