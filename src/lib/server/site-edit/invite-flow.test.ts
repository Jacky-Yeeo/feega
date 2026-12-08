import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { Http } from './handlers';
import { inviteStatus, openRequests, putLocalKeys, requestGithub } from './invite-flow';
import type { Studio } from './access';
import type { Vault } from './vault';

const ORG = 'org-1';
const SITE = { orgId: ORG, origin: 'https://client.com', repo: 'acme/site', branch: 'main' };

const dbOf = (extra: Record<string, unknown[]> = {}) =>
  fakeDb({ orgs_members: [{ org_id: ORG, user_id: 'ada', role: 'admin' }, { org_id: ORG, user_id: 'dev', role: 'developer' }], org_github_connections: [], org_access_requests: [], team_projects: [], ...extra });

describe('inviteStatus', () => {
  const adopt = async () => undefined;

  it('reports the role and whether the team GitHub is connected', async () => {
    const off = await inviteStatus(dbOf() as never, 'dev', ORG, adopt);
    const on = await inviteStatus(dbOf({ org_github_connections: [{ org_id: ORG, github_user_id: 1, login: 'agency', avatar_url: null, installation_ids: [] }] }) as never, 'ada', ORG, adopt);

    expect(off).toEqual({ status: Http.Ok, body: { ok: true, orgId: ORG, role: 'developer', github: false } });
    expect(on).toEqual({ status: Http.Ok, body: { ok: true, orgId: ORG, role: 'admin', github: true } });
  });

  it('refuses a non-member with 403 before adopting the team grant', async () => {
    const adopted: string[] = [];
    const reply = await inviteStatus(dbOf() as never, 'stranger', ORG, async (org) => void adopted.push(org));

    expect(reply.status).toBe(Http.Forbidden);
    expect(adopted).toEqual([]);
  });
});

describe('requestGithub', () => {
  const mails: { to: string; text: string }[] = [];
  const mail = async (to: string, text: string) => void mails.push({ to, text });
  const admins = async () => ['ada@agency.com'];

  it('stores one request and tells the admins by email', async () => {
    const db = dbOf();
    mails.length = 0;

    const reply = await requestGithub({ db: db as never, userId: 'dev', orgId: ORG, role: 'developer' }, { repo: 'acme/site', origin: 'https://client.com' }, { admins, mail });

    expect(reply.status).toBe(Http.Ok);
    expect(db.tables.org_access_requests).toHaveLength(1);
    expect(mails).toEqual([{ to: 'ada@agency.com', text: expect.stringContaining('acme/site') }]);
  });

  it('does not store or mail a second open request for the same repo', async () => {
    const db = dbOf();
    mails.length = 0;
    const who = { db: db as never, userId: 'dev', orgId: ORG, role: 'developer' };

    await requestGithub(who, { repo: 'acme/site', origin: 'https://client.com' }, { admins, mail });
    await requestGithub(who, { repo: 'acme/site', origin: 'https://client.com' }, { admins, mail });

    expect(db.tables.org_access_requests).toHaveLength(1);
    expect(mails).toHaveLength(1);
  });

  it('refuses a content editor and a bad repo', async () => {
    const who = { db: dbOf() as never, userId: 'bea', orgId: ORG };

    expect((await requestGithub({ ...who, role: 'content_editor' }, { repo: 'acme/site', origin: 'https://client.com' }, { admins, mail })).status).toBe(Http.Forbidden);
    expect((await requestGithub({ ...who, role: 'developer' }, { repo: 'nope', origin: 'https://client.com' }, { admins, mail })).status).toBe(Http.BadRequest);
    expect((await requestGithub({ ...who, role: 'developer' }, { repo: 'acme/site', origin: 'client.com/path' }, { admins, mail })).status).toBe(Http.BadRequest);
  });

  it('still succeeds when the email cannot be sent', async () => {
    const reply = await requestGithub({ db: dbOf() as never, userId: 'dev', orgId: ORG, role: 'developer' }, { repo: 'acme/site', origin: 'https://client.com' }, { admins, mail: async () => Promise.reject(new Error('smtp')) });

    expect(reply.status).toBe(Http.Ok);
  });
});

describe('openRequests', () => {
  it('lists the open requests to an admin only', async () => {
    const db = dbOf({ org_access_requests: [{ id: 'r1', org_id: ORG, requested_by: 'dev', kind: 'github', repo: 'acme/site', origin: 'https://client.com', created_at: 't', resolved_at: null }] });

    expect((await openRequests(db as never, ORG, 'admin')).body.requests).toHaveLength(1);
    expect((await openRequests(db as never, ORG, 'developer')).body.requests).toEqual([]);
  });
});

describe('putLocalKeys', () => {
  const stored: { projectId: string; vars: { key: string; value: string }[] }[] = [];
  const vault: Vault = { projectOf: async () => null, names: async () => [], values: async () => ({}), put: async (projectId, _user, vars) => void stored.push({ projectId, vars }) };
  const studioOf = (role: string, db = dbOf()): Studio => ({ site: SITE, role, userId: 'ada', editor: { name: 'Ada', email: '' }, hub: null, db } as never);

  it('stores the values without GitHub or pushed views', async () => {
    stored.length = 0;
    const reply = await putLocalKeys(studioOf('admin'), { vars: [{ key: 'API_TOKEN', value: 's3cret' }] }, vault);

    expect(reply.status).toBe(Http.Ok);
    expect(stored[0].vars).toEqual([{ key: 'API_TOKEN', value: 's3cret' }]);
    expect(JSON.stringify(reply.body)).not.toContain('s3cret');
  });

  it('refuses a content editor and a name that is not an environment variable', async () => {
    stored.length = 0;

    expect((await putLocalKeys(studioOf('content_editor'), { vars: [{ key: 'A', value: 'x' }] }, vault)).status).toBe(Http.Forbidden);
    expect((await putLocalKeys(studioOf('admin'), { vars: [{ key: 'a b; drop', value: 'x' }] }, vault)).status).toBe(Http.BadRequest);
    expect(stored).toEqual([]);
  });
});
