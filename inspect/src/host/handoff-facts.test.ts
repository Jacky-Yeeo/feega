import { describe, expect, it } from 'vitest';
import type { Files } from './invite/files';
import { memoryFiles } from './invite/memory-files';
import { Code, handoffFacts, type FactsPorts } from './handoff-facts';

const files = (map: Record<string, string>): Files => ({ read: async (path) => map[path] ?? null, list: async () => Object.keys(map) });

const PKG = JSON.stringify({ homepage: 'https://client.com' });
const FEEGA = 'https://oh.feega.app';

const ports = (over: Partial<FactsPorts> = {}): FactsPorts => ({
  signedIn: async () => true,
  files: files({ 'package.json': PKG }),
  feega: FEEGA,
  studio: async () => 'https://oh.feega.app/studio/client.com',
  role: async () => 'admin',
  ...over
});

describe('handoffFacts', () => {
  it('lists the key names the data views use', async () => {
    const view = JSON.stringify({ title: 'O', source: { kind: 'http', url: 'https://a.com', headers: { authorization: 'Bearer ${API_TOKEN}' } }, show: { shape: 'table' } });

    expect((await handoffFacts(ports({ files: memoryFiles({ 'package.json': PKG, '.feega/views/o.json': view }) }))).keyNames).toEqual(['API_TOKEN']);
    expect((await handoffFacts(ports())).keyNames).toEqual([]);
  });

  it('reads the live site, the Studio and the role', async () => {
    expect(await handoffFacts(ports())).toMatchObject({ site: 'https://client.com', studio: 'https://oh.feega.app/studio/client.com', role: 'admin' });
  });

  it('signed out asks Feega nothing', async () => {
    const asked: string[] = [];
    const facts = await handoffFacts(ports({ signedIn: async () => false, studio: async () => (asked.push('studio'), null), role: async () => (asked.push('role'), null) }));

    expect(facts).toMatchObject({ site: 'https://client.com', studio: null, role: null });
    expect(asked).toEqual([]);
  });

  it('a failing account call leaves studio and role empty', async () => {
    const facts = await handoffFacts(ports({ studio: async () => Promise.reject(new Error('down')), role: async () => Promise.reject(new Error('down')) }));

    expect(facts).toMatchObject({ studio: null, role: null });
  });

  it('a project without the script and an unknown framework both report the code as missing', async () => {
    expect((await handoffFacts(ports({ files: files({ 'package.json': PKG, 'index.html': '<html><head></head><body></body></html>' }) }))).code).toBe(Code.Missing);
    expect((await handoffFacts(ports())).code).toBe(Code.Missing);
  });

  it('a page that already carries the script reports the code as installed', async () => {
    const plan = await import('./invite/code-plan').then((m) => m.planCode(files({ 'package.json': PKG, 'index.html': '<html><head></head><body></body></html>' }), FEEGA));
    const installed = files({ 'package.json': PKG, ...Object.fromEntries(plan.edits.map((edit) => [edit.path, edit.content])) });

    expect((await handoffFacts(ports({ files: installed }))).code).toBe(Code.Installed);
  });
});
