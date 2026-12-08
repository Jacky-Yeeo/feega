import { describe, expect, it } from 'vitest';
import type { Files } from './invite/files';
import { publishFacts, type FactsPorts } from './publish-facts';

const files = (map: Record<string, string>): Files => ({ read: async (path) => map[path] ?? null, list: async () => [] });

const ports = (over: Partial<FactsPorts> = {}): FactsPorts => ({
  signedIn: async () => true,
  files: files({ 'package.json': JSON.stringify({ homepage: 'https://client.com' }) }),
  studio: async () => 'https://oh.feega.app/studio/client.com',
  role: async () => 'admin',
  ...over
});

describe('publishFacts', () => {
  it('reads the live site, the Studio and the role', async () => {
    expect(await publishFacts(ports())).toEqual({ site: 'https://client.com', studio: 'https://oh.feega.app/studio/client.com', role: 'admin' });
  });

  it('signed out asks Feega nothing', async () => {
    const asked: string[] = [];
    const facts = await publishFacts(ports({ signedIn: async () => false, studio: async () => (asked.push('studio'), null), role: async () => (asked.push('role'), null) }));

    expect(facts).toEqual({ site: 'https://client.com', studio: null, role: null });
    expect(asked).toEqual([]);
  });

  it('a failing account call leaves studio and role empty', async () => {
    const facts = await publishFacts(ports({ studio: async () => Promise.reject(new Error('down')), role: async () => Promise.reject(new Error('down')) }));

    expect(facts).toEqual({ site: 'https://client.com', studio: null, role: null });
  });
});
