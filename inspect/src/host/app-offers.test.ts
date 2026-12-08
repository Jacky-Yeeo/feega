import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appOffers } from './app-offers';
import { factsOf } from './dev-server';

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-offers-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}

const manifest = (name: string, deps: Record<string, string>) => JSON.stringify({ name, scripts: { dev: 'x' }, dependencies: deps });

const TWO_APPS = {
  'package.json': '{"private":true}',
  'apps/web/package.json': manifest('@acme/web', { next: '15' }),
  'apps/docs/package.json': manifest('docs', { astro: '5' }),
  'packages/ui/package.json': JSON.stringify({ name: '@acme/ui', dependencies: { react: '19' } })
};

describe('the apps the picker offers', () => {
  it('lists each app with its name, folder and framework, and leaves libraries out', async () => {
    const root = repo(TWO_APPS);

    expect(await appOffers(root, await factsOf(root))).toEqual([
      { name: 'docs', path: 'apps/docs', framework: 'Astro', icon: null },
      { name: '@acme/web', path: 'apps/web', framework: 'Next.js', icon: null }
    ]);
  });

  it('shows the favicon of the app when it has one', async () => {
    const root = repo({ ...TWO_APPS, 'apps/web/public/favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    const offers = await appOffers(root, await factsOf(root));

    expect(offers.find((o) => o.path === 'apps/web')?.icon).toBe(`data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}`);
    expect(offers.find((o) => o.path === 'apps/docs')?.icon).toBeNull();
  });

  it('skips a favicon too large to ship in a message', async () => {
    const root = repo({ ...TWO_APPS, 'apps/web/public/favicon.svg': `<svg>${'x'.repeat(40_000)}</svg>` });

    expect((await appOffers(root, await factsOf(root))).every((o) => o.icon === null)).toBe(true);
  });

  it('names an app without a package name after its folder', async () => {
    const root = repo({ 'package.json': '{"private":true}', 'apps/a/package.json': JSON.stringify({ scripts: { dev: 'x' }, dependencies: { vite: '5' } }), 'apps/b/package.json': manifest('b', { vite: '5' }) });

    expect((await appOffers(root, await factsOf(root))).map((o) => o.name)).toEqual(['a', 'b']);
  });
});
