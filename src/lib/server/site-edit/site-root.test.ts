import { describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));
import { github } from '$lib/server/cloud-vm/github';
import { Verdict } from '@feega/site-text/match';
import { fakeGithub } from './fake-github';
import { HostPolicy } from './live-page';
import { writeEdits } from './handlers';
import { saveSite, siteOf, sitesOf } from './sites';
import { pageFields, pagesOf } from './studio';

const keeper = { current: async () => 'token', renew: async () => 'token' };
const ELSEWHERE = 900;
const crowd = Object.fromEntries(Array.from({ length: ELSEWHERE }, (_, at) => [`cloud/part-${String(at).padStart(4, '0')}.ts`, `export const part${at} = 'part ${at}';`]));
const MONOREPO = {
  ...crowd,
  'landing/src/routes/+page.svelte': '<h1>Design in your codebase</h1>\n<a href="/download">Get Feega</a>',
  'landing/src/routes/pricing/+page.svelte': '<p>Free to start</p>',
  'src/routes/+page.svelte': '<h1>Design in your codebase</h1>',
  'src/routes/app/+page.svelte': '<p>Your studios</p>',
  'web-docs/src/pages/index.astro': '<h1>Design in your codebase</h1>',
  'landing/package.json': '{}'
};
const SITE = { origin: 'https://www.feega.app', repo: 'acme/feega', branch: 'main' };
const hubOf = (remote = fakeGithub(MONOREPO)) => ({ remote, hub: github(keeper, { send: remote.send }) });

describe('site root', () => {
  it('reports a text shared with other apps of the repo when the site has no root', async () => {
    const lean = Object.fromEntries(Object.entries(MONOREPO).filter(([path]) => !path.startsWith('cloud/')));
    const reply = await pageFields(hubOf(fakeGithub(lean)).hub, SITE, '/', ['Design in your codebase']);

    expect(reply.fields[0].verdict).toBe(Verdict.Shared);
  });

  it('loses the site texts past the file limit when the site has no root', async () => {
    const reply = await pageFields(hubOf().hub, SITE, '/', ['Get Feega']);

    expect(reply.fields[0].verdict).toBe(Verdict.Locked);
  });

  it('maps the texts of the root only, even when the repo is bigger than the file limit', async () => {
    const reply = await pageFields(hubOf().hub, { ...SITE, root: 'landing' }, '/', ['Design in your codebase', 'Get Feega']);

    expect(reply.fields.map((field) => [field.text, field.verdict])).toEqual([['Design in your codebase', Verdict.Editable], ['Get Feega', Verdict.Editable]]);
  });

  it('lists the routes of the root only', async () => {
    const reply = await pagesOf(hubOf().hub, { ...SITE, root: 'landing' }, HostPolicy.AnyHost, async () => new Response('no', { status: 404 }));

    expect(reply.pages).toEqual(['/', '/pricing']);
  });

  it('writes the edit into the file under the root and leaves the other apps alone', async () => {
    const { hub, remote } = hubOf();
    const scope = { ...SITE, root: 'landing' };
    const fields = (await pageFields(hub, scope, '/', ['Get Feega'])).fields;
    const edit = { file: fields[0].places[0].file, occurrence: fields[0].places[0].occurrence, before: 'Get Feega', after: 'Try Feega' };

    const reply = await writeEdits(hub, scope, [edit], { name: 'Bea', email: 'bea@x.test' });

    expect(reply.status).toBe(200);
    expect(remote.filesAt(remote.head())['landing/src/routes/+page.svelte']).toContain('Try Feega');
    expect(remote.filesAt(remote.head())['src/routes/+page.svelte']).toBe(MONOREPO['src/routes/+page.svelte']);
  });
});

describe('site rows', () => {
  it('reads the root of a site from the body and keeps it when saved', async () => {
    const saved: Record<string, unknown>[] = [];
    const db = { from: () => ({ upsert: async (row: Record<string, unknown>) => (saved.push(row), { error: null }) }) };

    await saveSite(db, { userId: 'u', orgId: 'o' }, siteOf({ ...SITE, root: 'landing' })!);

    expect(saved[0].root).toBe('landing');
  });

  it('does not send a root column for a site without one', async () => {
    const saved: Record<string, unknown>[] = [];
    const db = { from: () => ({ upsert: async (row: Record<string, unknown>) => (saved.push(row), { error: null }) }) };

    await saveSite(db, { userId: 'u', orgId: 'o' }, siteOf(SITE)!);

    expect('root' in saved[0]).toBe(false);
  });

  it('refuses a root that climbs out of the repo', () => {
    expect(siteOf({ ...SITE, root: '../secrets' })).toBeNull();
  });

  it('reads the root column when the table has it', async () => {
    const db = { from: () => ({ select: () => ({ in: async () => ({ data: [{ org_id: 'o', origin: SITE.origin, repo: SITE.repo, branch: 'main', root: 'landing' }], error: null }) }) }) };

    expect((await sitesOf(db, ['o']))[0].root).toBe('landing');
  });
});
