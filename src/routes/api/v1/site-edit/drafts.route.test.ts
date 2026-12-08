import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ addresses: ['93.184.216.34'], serviceDb: {} as unknown, userId: 'bea', hub: null as unknown, db: null as unknown as import('$lib/server/cloud/testing/fake-db').FakeDb, vault: new Map<string, string>() }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: mocks.userId, email: `${mocks.userId}@cliente.com` }, orgId: 'org-1' } })
}));
vi.mock('node:dns/promises', () => ({ lookup: async () => mocks.addresses.map((address) => ({ address, family: 4 })) }));
vi.mock('$lib/server/site-edit/pinned-fetch', () => ({ pinnedFetch: (url: URL, init: RequestInit & { pin?: string }) => fetch(url, { ...init, headers: { ...(init.headers as object), 'x-pinned-to': init.pin ?? '' } }) }));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubForOrg: async () => mocks.hub }));
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret' }));
vi.mock('$lib/server/cloud-env/service-db', () => ({ envDb: () => mocks.serviceDb }));
vi.mock('$lib/server/cloud-env/store', () => ({
  listEnv: async () => [...mocks.vault.keys()].map((key) => ({ key, updatedAt: '' })),
  envOf: async () => Object.fromEntries(mocks.vault),
  putEnv: async (_db: unknown, _scope: unknown, vars: { key: string; value: string }[]) => {
    vars.forEach(({ key, value }) => mocks.vault.set(key, value));

    return { count: vars.length };
  }
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { github } from '$lib/server/cloud-vm/github';
import { fakeGithub } from '$lib/server/site-edit/fake-github';
import { runDue } from '$lib/server/site-edit/schedule-run';
import { GET as listDrafts, PUT as putDraft } from './drafts/+server';
import { POST as publish } from './publish/+server';
import { POST as review } from './review/+server';
import { GET as listSchedules, PATCH as changeSchedule, POST as schedule } from './schedules/+server';
import { GET as listViews, POST as runView } from './views/+server';
import { GET as listKeys, PUT as putKeys } from './keys/+server';

const ORIGIN = 'https://cliente.com';
const REPO = 'acme/site';
const SITE = { 'src/routes/+page.svelte': '<h1>Build faster</h1>\n<p>Welcome</p>', 'package.json': '{"name":"x"}' };
const keeper = { current: async () => 'token', renew: async () => 'token' };
const SECRET = 'sk_live_abcdef123456';
const KEY_NAME = 'ACME_API_KEY';
const VIEWS = {
  '.feega/views/orders.json': JSON.stringify({ title: 'Orders', audience: 'client', source: { kind: 'http', url: 'https://api.example.com/orders', headers: { 'x-api-key': `\${${KEY_NAME}}` }, path: 'rows' }, show: { shape: 'table' } }),
  '.feega/views/margins.json': JSON.stringify({ title: 'Margins', source: { kind: 'http', url: 'https://api.example.com/margins', headers: { 'x-api-key': `\${${KEY_NAME}}` } }, show: { shape: 'table' } })
};

const TABLES = () => ({
  orgs_members: [
    { org_id: 'org-1', user_id: 'bea', role: 'content_editor' },
    { org_id: 'org-1', user_id: 'ada', role: 'admin' },
    { org_id: 'org-1', user_id: 'dev', role: 'developer' },
    { org_id: 'org-1', user_id: 'vic', role: 'viewer' }
  ],
  org_sites: [{ org_id: 'org-1', origin: ORIGIN, repo: REPO, branch: 'main' }],
  profiles: [{ id: 'bea', name: 'Cleo Client' }],
  site_drafts: [],
  site_schedules: [],
  team_projects: []
});

const as = (userId: string) => void (mocks.userId = userId);
const call = (handler: unknown, init: { method?: string; body?: Record<string, unknown>; query?: string } = {}) =>
  (handler as (event: unknown) => Promise<Response>)({ request: new Request('https://oh.feega.app', { method: init.method ?? 'GET', body: init.body ? JSON.stringify({ origin: ORIGIN, ...init.body }) : undefined }), url: new URL(`https://oh.feega.app/x?origin=${encodeURIComponent(ORIGIN)}${init.query ?? ''}`) });
const draft = (text: string, extra: Record<string, unknown> = {}) => call(putDraft, { method: 'PUT', body: { route: '/', original: 'Build faster', text, ...extra } });
const connect = (files: Record<string, string> = SITE) => {
  const remote = fakeGithub(files);
  mocks.hub = github(keeper, { send: remote.send });

  return remote;
};
const patched = (remote: ReturnType<typeof fakeGithub>) => remote.requests.some((line) => line.startsWith('PATCH'));
const open = () => mocks.db.tables.site_drafts.filter((row) => row.status === 'draft');
const FUTURE = () => new Date(Date.now() + 3_600_000).toISOString();

beforeEach(() => {
  mocks.userId = 'bea';
  mocks.addresses = ['93.184.216.34'];
  mocks.hub = null;
  mocks.vault.clear();
  mocks.serviceDb = fakeDb({ team_projects: [] });
  mocks.db = fakeDb(TABLES(), { unique: { site_drafts: ['org_id', 'origin', 'route', 'field_key'] } });
  vi.unstubAllGlobals();
});

describe('drafts', () => {
  it('saves a draft per field and never publishes it', async () => {
    const remote = connect();

    expect((await draft('Ship faster')).status).toBe(200);

    expect(mocks.db.tables.site_drafts).toHaveLength(1);
    expect(patched(remote)).toBe(false);
  });

  it('shows a collaborator the draft with who and when', async () => {
    connect();
    await draft('Ship faster');
    as('ada');

    const body = await (await call(listDrafts)).json();

    expect(body.drafts).toHaveLength(1);
    expect(body.drafts[0]).toMatchObject({ route: '/', original: 'Build faster', text: 'Ship faster', by: 'Cleo Client', status: 'draft' });
    expect(Date.parse(body.drafts[0].at)).not.toBeNaN();
  });

  it('names the author of a draft by their profile name', async () => {
    connect();
    await draft('Ship faster');

    const body = await (await call(listDrafts)).json();

    expect(body.drafts[0].by).toBe('Cleo Client');
  });

  it('keeps one draft however many times a field is edited, naming the last editor', async () => {
    connect();
    await draft('Ship faster');
    as('ada');
    await draft('Ship fastest');

    const body = await (await call(listDrafts)).json();

    expect(body.drafts.map((one: { text: string; by: string }) => [one.text, one.by])).toEqual([['Ship fastest', 'ada']]);
  });

  it('drops the draft when the text goes back to the original', async () => {
    connect();
    await draft('Ship faster');
    await draft('Build faster');

    expect(mocks.db.tables.site_drafts).toHaveLength(0);
  });

  it('refuses a viewer', async () => {
    connect();
    as('vic');

    expect((await draft('x')).status).toBe(403);
  });
});

describe('publish', () => {
  it('commits every draft in one commit through the team GitHub, then clears them', async () => {
    const remote = connect();
    await draft('Ship faster');
    const before = remote.head();

    const reply = await call(publish, { method: 'POST', body: {} });
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(body.published).toBe(1);
    expect(remote.head()).not.toBe(before);
    expect(remote.filesAt(body.sha)['src/routes/+page.svelte']).toContain('<h1>Ship faster</h1>');
    expect(open()).toHaveLength(0);
    expect(mocks.db.tables.site_drafts[0]).toMatchObject({ status: 'published', text: 'Ship faster', original: 'Build faster' });
  });

  it('publishes only the selected pages and leaves the other drafts', async () => {
    const remote = connect({ ...SITE, 'src/routes/about/+page.svelte': '<p>About us</p>' });
    await draft('Ship faster');
    await call(putDraft, { method: 'PUT', body: { route: '/about', original: 'About us', text: 'Who we are' } });

    await call(publish, { method: 'POST', body: { routes: ['/about'] } });

    expect(remote.filesAt(remote.head())['src/routes/about/+page.svelte']).toContain('Who we are');
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toContain('Build faster');
    expect(open().map((row) => row.route)).toEqual(['/']);
  });

  it('sends an image change to approval instead of committing it', async () => {
    const remote = connect();
    await draft('hero2.png', { kind: 'image' });

    const body = await (await call(publish, { method: 'POST', body: {} })).json();

    expect(body).toMatchObject({ published: 0, pending: 1 });
    expect(patched(remote)).toBe(false);
    expect(mocks.db.tables.site_drafts[0].status).toBe('pending');
  });

  it('refuses when the literal moved at HEAD and keeps the drafts', async () => {
    const remote = connect();
    await draft('Ship faster');
    remote.advance({ ...SITE, 'src/routes/+page.svelte': '<h1>Build slower</h1>' });

    const reply = await call(publish, { method: 'POST', body: {} });

    expect(reply.status).toBe(409);
    expect(mocks.db.tables.site_drafts).toHaveLength(1);
  });

  it('refuses when the branch moves while committing and keeps the drafts', async () => {
    const remote = connect();
    await draft('Ship faster');
    remote.advanceWhileCommitting({ ...SITE, 'README.md': 'moved' });

    const reply = await call(publish, { method: 'POST', body: {} });

    expect(reply.status).toBe(409);
    expect(remote.filesAt(remote.head())['README.md']).toBe('moved');
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toContain('Build faster');
    expect(open()).toHaveLength(1);
  });

  it('commits the same drafts once when two people publish at the same time', async () => {
    const remote = connect();
    await draft('Ship faster');
    const before = remote.head();

    const replies = await Promise.all([call(publish, { method: 'POST', body: {} }), call(publish, { method: 'POST', body: {} })]);

    expect(replies.map((one) => one.status).sort()).toEqual([200, 409]);
    expect(remote.head()).not.toBe(before);
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toContain('<h1>Ship faster</h1>');
  });

  it('answers 400 with no drafts', async () => {
    connect();

    expect((await call(publish, { method: 'POST', body: {} })).status).toBe(400);
  });
});

describe('approval', () => {
  const pending = async () => {
    const remote = connect();
    await draft('Ship faster', { kind: 'image' });
    await call(publish, { method: 'POST', body: {} });

    return remote;
  };

  it('lets an admin approve a waiting change, which is committed', async () => {
    const remote = await pending();
    as('ada');

    const reply = await call(review, { method: 'POST', body: { decision: 'approve' } });
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(body.published).toBe(1);
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toContain('<h1>Ship faster</h1>');
    expect(mocks.db.tables.site_drafts[0].status).toBe('published');
  });

  it('sends a rejected change back to draft without committing', async () => {
    const remote = await pending();
    as('ada');

    const reply = await call(review, { method: 'POST', body: { decision: 'reject' } });

    expect(reply.status).toBe(200);
    expect(patched(remote)).toBe(false);
    expect(mocks.db.tables.site_drafts[0].status).toBe('draft');
  });

  it('refuses a content editor who tries to approve', async () => {
    const remote = await pending();

    const reply = await call(review, { method: 'POST', body: { decision: 'approve' } });

    expect(reply.status).toBe(403);
    expect(patched(remote)).toBe(false);
    expect(mocks.db.tables.site_drafts[0].status).toBe('pending');
  });

  it('answers 400 with nothing waiting', async () => {
    connect();
    as('ada');

    expect((await call(review, { method: 'POST', body: { decision: 'approve' } })).status).toBe(400);
  });
});

describe('the surface that edited', () => {
  const trailerOf = (remote: ReturnType<typeof fakeGithub>) => remote.messageAt(remote.head())!.split('\n').find((line) => line.startsWith('Edited-with'));

  it.each([
    [undefined, 'Edited-with: Feega Studio'],
    ['chrome-extension', 'Edited-with: Feega Chrome extension'],
    ['editor', 'Edited-with: Feega editor'],
    ['something-else', 'Edited-with: Feega Studio']
  ])('names %s in the commit', async (surface, trailer) => {
    const remote = connect();
    await draft('Ship faster');

    await call(publish, { method: 'POST', body: { surface } });

    expect(trailerOf(remote)).toBe(trailer);
  });

  it('keeps the surface of whoever scheduled it', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE(), surface: 'editor' } });

    await runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: () => new Date(Date.now() + 7_200_000) });

    expect(trailerOf(remote)).toBe('Edited-with: Feega editor');
  });
});

describe('scheduled publish', () => {
  const when = (offset: number) => () => new Date(Date.now() + offset);

  it('snapshots the drafts and publishes them when due, once', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });
    await draft('Ship even faster');
    const run = () => runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(7_200_000) });

    const first = await run();
    const second = await run();

    expect(first).toEqual({ published: 1, failed: 0 });
    expect(second).toEqual({ published: 0, failed: 0 });
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toContain('<h1>Ship faster</h1>');
    expect(open().map((row) => row.text)).toEqual(['Ship even faster']);
    expect(mocks.db.tables.site_schedules[0].status).toBe('published');
  });

  it('runs again a schedule left running by a crash, and only once', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });
    Object.assign(mocks.db.tables.site_schedules[0], { status: 'running', started_at: new Date(Date.now() + 3_600_000).toISOString() });
    const run = () => runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(7_200_000) });

    const first = await run();
    const second = await run();

    expect(first).toEqual({ published: 1, failed: 0 });
    expect(second).toEqual({ published: 0, failed: 0 });
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toContain('<h1>Ship faster</h1>');
  });

  it('leaves alone a schedule that started running a moment ago', async () => {
    connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });
    Object.assign(mocks.db.tables.site_schedules[0], { status: 'running', started_at: new Date(Date.now() + 7_190_000).toISOString() });

    expect(await runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(7_200_000) })).toEqual({ published: 0, failed: 0 });
  });

  it('shows a failed schedule a plain reason, never the database error', async () => {
    connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });

    await runDue({ db: mocks.db, hubFor: async () => Promise.reject(new Error('drafts settle: new row for relation "site_drafts" violates check constraint')), now: when(7_200_000) });

    expect(mocks.db.tables.site_schedules[0]).toMatchObject({ status: 'failed', error: 'Publishing failed. Try again or publish by hand' });
  });

  it('names the scheduler with their email on the commit', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });

    await runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(7_200_000) });

    expect(remote.messageAt(remote.head())).toContain('Feega-Editor: Cleo Client <bea@cliente.com>');
  });

  it('does not run before its time', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });

    await runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(0) });

    expect(patched(remote)).toBe(false);
  });

  it('marks a refused publish failed with the reason, and a reschedule can retry it', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });
    remote.advance({ ...SITE, 'src/routes/+page.svelte': '<h1>Build slower</h1>' });
    await runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(7_200_000) });

    const listed = (await (await call(listSchedules)).json()).schedules;

    expect(listed[0].status).toBe('failed');
    expect(listed[0].error).toBeTruthy();
    const again = await call(changeSchedule, { method: 'PATCH', body: { id: listed[0].id, runAt: FUTURE() } });
    expect(again.status).toBe(200);
    expect(mocks.db.tables.site_schedules[0].status).toBe('scheduled');
  });

  it('cancels a scheduled publish, which then never runs', async () => {
    const remote = connect();
    await draft('Ship faster');
    await call(schedule, { method: 'POST', body: { runAt: FUTURE() } });
    const id = mocks.db.tables.site_schedules[0].id;

    expect((await call(changeSchedule, { method: 'PATCH', body: { id } })).status).toBe(200);
    await runDue({ db: mocks.db, hubFor: async () => mocks.hub as never, now: when(7_200_000) });

    expect(patched(remote)).toBe(false);
  });

  it('refuses a time in the past and an empty draft list', async () => {
    connect();
    await draft('Ship faster');

    expect((await call(schedule, { method: 'POST', body: { runAt: '2020-01-01T00:00:00Z' } })).status).toBe(400);
    mocks.db.tables.site_drafts = [];
    expect((await call(schedule, { method: 'POST', body: { runAt: FUTURE() } })).status).toBe(400);
  });
});

describe('data views and keys', () => {
  const fetches: string[] = [];
  const answerRows = () =>
    vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
      fetches.push(JSON.stringify(init.headers));

      return new Response(JSON.stringify({ rows: [{ id: 1, total: 40 }] }), { headers: { 'content-type': 'application/json' } });
    });

  beforeEach(() => {
    fetches.length = 0;
    connect({ ...SITE, ...VIEWS });
  });

  it('lets an admin upload only the keys a view uses, and never echoes the value', async () => {
    as('ada');

    const listed = await (await call(listKeys)).json();
    const stored = await call(putKeys, { method: 'PUT', body: { vars: [{ key: KEY_NAME, value: SECRET }] } });
    const text = await stored.text();

    expect(listed.keys).toEqual([{ name: KEY_NAME, published: false }]);
    expect(stored.status).toBe(200);
    expect(text).not.toContain(SECRET);
    expect(mocks.vault.get(KEY_NAME)).toBe(SECRET);
    expect(JSON.parse(text).keys).toEqual([{ name: KEY_NAME, published: true }]);
  });

  it('lets a developer upload the keys of the views they wrote', async () => {
    as('dev');

    const listed = await call(listKeys);
    const stored = await call(putKeys, { method: 'PUT', body: { vars: [{ key: KEY_NAME, value: SECRET }] } });

    expect(listed.status).toBe(200);
    expect(stored.status).toBe(200);
    expect(mocks.vault.get(KEY_NAME)).toBe(SECRET);
  });

  it('refuses a key no view uses, and a client who tries to publish keys', async () => {
    as('ada');
    expect((await call(putKeys, { method: 'PUT', body: { vars: [{ key: 'OTHER', value: SECRET }] } })).status).toBe(400);
    as('bea');
    expect((await call(putKeys, { method: 'PUT', body: { vars: [{ key: KEY_NAME, value: SECRET }] } })).status).toBe(403);
    expect((await call(listKeys)).status).toBe(403);
    expect(mocks.vault.size).toBe(0);
  });

  it('shows a client only the client views', async () => {
    const asClient = await (await call(listViews)).json();
    as('ada');
    const asAgency = await (await call(listViews)).json();

    expect(asClient.views.map((one: { id: string }) => one.id)).toEqual(['orders']);
    expect(asAgency.views.map((one: { id: string }) => one.id).sort()).toEqual(['margins', 'orders']);
  });

  it('refuses a client an agency view as if it did not exist', async () => {
    mocks.vault.set(KEY_NAME, SECRET);
    answerRows();

    const body = await (await call(runView, { method: 'POST', body: { id: 'margins' } })).json();

    expect(body.result.rows).toEqual([]);
    expect(body.result.error).toContain('No view named');
    expect(fetches).toHaveLength(0);
  });

  it('runs a view on the server with the stored key and returns rows only', async () => {
    mocks.vault.set(KEY_NAME, SECRET);
    mocks.serviceDb = fakeDb({ team_projects: [{ id: 'p1', org_id: 'org-1', repo: REPO }] });
    answerRows();

    const reply = await call(runView, { method: 'POST', body: { id: 'orders' } });
    const text = await reply.text();

    expect(JSON.parse(text).result.rows).toEqual([{ id: 1, total: 40 }]);
    expect(fetches[0]).toContain(SECRET);
    expect(fetches[0]).toContain('93.184.216.34');
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(KEY_NAME);
    expect(text).not.toContain('api.example.com');
  });

  it('runs a keyed view for a content editor whose own client cannot see the team project', async () => {
    mocks.vault.set(KEY_NAME, SECRET);
    mocks.serviceDb = fakeDb({ team_projects: [{ id: 'p1', org_id: 'org-1', repo: REPO }] });
    answerRows();

    const body = await (await call(runView, { method: 'POST', body: { id: 'orders' } })).json();

    expect(body.result.rows).toEqual([{ id: 1, total: 40 }]);
  });

  it('tells the client to ask the developer when the key is missing, naming nothing', async () => {
    mocks.serviceDb = fakeDb({ team_projects: [{ id: 'p1', org_id: 'org-1', repo: REPO }] });
    answerRows();

    const text = await (await call(runView, { method: 'POST', body: { id: 'orders' } })).text();

    expect(text).toContain("Ask your developer to publish this view's keys");
    expect(text).not.toContain(KEY_NAME);
  });

  it('refuses a view whose address resolves to a private network, sending no key', async () => {
    mocks.vault.set(KEY_NAME, SECRET);
    mocks.serviceDb = fakeDb({ team_projects: [{ id: 'p1', org_id: 'org-1', repo: REPO }] });
    mocks.addresses = ['169.254.169.254'];
    answerRows();
    as('ada');

    const body = await (await call(runView, { method: 'POST', body: { id: 'orders' } })).json();

    expect(body.result.rows).toEqual([]);
    expect(fetches).toHaveLength(0);
  });

  it('hides the secret from an error the source produced', async () => {
    mocks.vault.set(KEY_NAME, SECRET);
    mocks.serviceDb = fakeDb({ team_projects: [{ id: 'p1', org_id: 'org-1', repo: REPO }] });
    vi.stubGlobal('fetch', async () => {
      throw new Error(`boom ${SECRET}`);
    });

    const client = await (await call(runView, { method: 'POST', body: { id: 'orders' } })).text();
    as('ada');
    const agency = await (await call(runView, { method: 'POST', body: { id: 'orders' } })).text();

    expect(client).not.toContain(SECRET);
    expect(agency).not.toContain(SECRET);
  });
});
