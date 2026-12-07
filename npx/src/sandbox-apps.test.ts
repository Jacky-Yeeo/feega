import { describe, expect, it } from 'vitest';
import { Framework } from '../../packages/dev-run/src/run-plan';
import { severalChooser, sandboxChooser, startAppOf } from './sandbox-apps';

describe('the app a Cloud sandbox opens', () => {
  it('is the folder the sandbox names, with or without ./', () => {
    expect(startAppOf({ FEEGA_APP: 'apps/web' })).toBe('apps/web');
    expect(startAppOf({ FEEGA_APP: './apps/web' })).toBe('apps/web');
  });

  it('is none when nothing is named, or the name leaves the repository or is not a folder', () => {
    expect(startAppOf({})).toBeNull();
    expect(startAppOf({ FEEGA_APP: '' })).toBeNull();
    expect(startAppOf({ FEEGA_APP: '../outside' })).toBeNull();
    expect(startAppOf({ FEEGA_APP: 'a; ls' })).toBeNull();
  });
});

describe('choosing an app in a Cloud sandbox', () => {
  it('prints the apps with their frameworks for the web app to list, and chooses none', async () => {
    const said: string[] = [];
    const choose = sandboxChooser((line) => said.push(line), async () => [{ dir: 'apps/docs', framework: Framework.Astro }, { dir: 'apps/web', framework: Framework.Next }, { dir: 'tools/x', framework: Framework.Vite }]);

    expect(await choose(['apps/docs', 'apps/web'], '/vercel/app')).toBeNull();
    expect(said).toEqual(['feega: apps: apps/docs:astro,apps/web:next']);
  });
});

describe('a repository with several apps and no package.json at its root', () => {
  const apps = [{ label: 'a', app: '/w/a' }, { label: 'b', app: '/w/b' }];

  it('opens the workspace in a sandbox, so the host lists the apps to choose from instead of failing', async () => {
    expect(await severalChooser(true, '/w', async () => '/w/a')(apps)).toBe('/w');
  });

  it('asks the user outside a sandbox, as before', async () => {
    expect(await severalChooser(false, '/w', async () => '/w/b')(apps)).toBe('/w/b');
  });
});
