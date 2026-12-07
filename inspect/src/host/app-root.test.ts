import { describe, expect, it } from 'vitest';
import { sep } from 'node:path';
import { n } from './test-paths';
import { appListing, appRootOf, appSwitch, appsUnder, chosenApp, hasDevScript, isWebProject } from './app-root';

const tree = (posixFiles: string[], scriptless: string[] = []) => {
  const files = posixFiles.map(n);
  return {
    has: async (path: string) => files.includes(path),
    runs: async (dir: string) => !scriptless.map(n).includes(dir),
    dirs: async (path: string) => [...new Set(files.filter((f) => f.startsWith(n(`${path}/`))).map((f) => f.slice(path.length + 1).split(sep)[0]).filter((name) => !name.includes('.')))]
  };
};

describe('the app a click designs', () => {
  it('a subfolder with its own package.json is the app root', async () => {
    const fs = tree([n('/repo/package.json'), n('/repo/landing/package.json')]);

    expect(await appRootOf(n('/repo/landing'), n('/repo'), fs.has)).toBe(n('/repo/landing'));
  });

  it('a folder inside an app climbs to the nearest package.json', async () => {
    const fs = tree([n('/repo/landing/package.json')]);

    expect(await appRootOf(n('/repo/landing/src/lib'), n('/repo'), fs.has)).toBe(n('/repo/landing'));
  });

  it('a file resolves through its folder', async () => {
    const fs = tree([n('/repo/landing/package.json')]);

    expect(await appRootOf(n('/repo/landing/src/Hero.svelte'), n('/repo'), fs.has)).toBe(n('/repo/landing'));
  });

  it('a folder with a dot in its name is a folder, not a file', async () => {
    const fs = tree([n('/code/traidue.com/package.json')]);

    expect(await chosenApp(n('/code/traidue.com'), n('/code/traidue.com'), fs, async () => null)).toBe(n('/code/traidue.com'));
  });

  it('nothing above the workspace counts', async () => {
    const fs = tree([n('/package.json')]);

    expect(await appRootOf(n('/repo/x'), n('/repo'), fs.has)).toBe(null);
  });
});

describe('apps under a workspace without one at the root', () => {
  it('lists the folders with a package.json, two levels deep, skipping node_modules', async () => {
    const fs = tree([n('/repo/landing/package.json'), n('/repo/apps/web/package.json'), n('/repo/node_modules/x/package.json'), n('/repo/docs/readme.md')]);

    expect(await appsUnder(n('/repo'), fs.has, fs.dirs, fs.runs)).toEqual([n('/repo/apps/web'), n('/repo/landing')]);
  });
});

describe('apps without a dev script', () => {
  it('are not listed as apps to open', async () => {
    const fs = tree([n('/repo/landing/package.json'), n('/repo/tools/package.json')], [n('/repo/tools')]);

    expect(await appsUnder(n('/repo'), fs.has, fs.dirs, fs.runs)).toEqual([n('/repo/landing')]);
  });
});

describe('the app a session opens', () => {
  const never = async () => {
    throw new Error('asked');
  };

  it('the folder with its own package.json opens without asking', async () => {
    const fs = tree([n('/repo/landing/package.json')]);

    expect(await chosenApp(n('/repo/landing'), n('/repo'), fs, never)).toBe(n('/repo/landing'));
  });

  it('a single app under the workspace opens without asking', async () => {
    const fs = tree([n('/repo/apps/web/package.json')]);

    expect(await chosenApp(n('/repo'), n('/repo'), fs, never)).toBe(n('/repo/apps/web'));
  });

  it('several apps ask which one, with paths relative to the workspace', async () => {
    const fs = tree([n('/repo/apps/web/package.json'), n('/repo/landing/package.json')]);
    const asked: string[][] = [];

    const app = await chosenApp(n('/repo'), n('/repo'), fs, async (apps) => (asked.push(apps.map((a) => a.label)), apps[1].app));

    expect(asked).toEqual([['apps/web', 'landing']]);
    expect(app).toBe(n('/repo/landing'));
  });

  it('no app is null', async () => {
    expect(await chosenApp(n('/repo'), n('/repo'), tree([]), never)).toBe(null);
  });

  it('a folder of plain pages, with no package.json, is the app', async () => {
    expect(await chosenApp(n('/site'), n('/site'), tree([n('/site/index.html')]), never)).toBe(n('/site'));
  });

  it('a folder with a single html page is the app too', async () => {
    const fs = { ...tree([n('/site/tutorial.html')]), html: async () => true };

    expect(await chosenApp(n('/site'), n('/site'), fs, never)).toBe(n('/site'));
  });

  it('a package.json app below wins over a plain page at the top', async () => {
    expect(await chosenApp(n('/repo'), n('/repo'), tree([n('/repo/index.html'), n('/repo/web/package.json')]), never)).toBe(n('/repo/web'));
  });
});

describe('a dev-like script', () => {
  it.each([
    ['{"scripts":{"dev":"vite"}}', true],
    ['{"scripts":{"start":"node ."}}', true],
    ['{"scripts":{"build":"x"}}', false],
    ['{}', false],
    ['not json', false]
  ])('%s -> %s', (manifest, expected) => {
    expect(hasDevScript(manifest)).toBe(expected);
  });
});

describe('a web project manifest', () => {
  it.each([
    ['{"dependencies":{"next":"15"}}', true],
    ['{"devDependencies":{"vite":"6"}}', true],
    ['{"scripts":{"dev":"node server.js"}}', true],
    ['{"scripts":{"build":"tsc"},"dependencies":{"lodash":"4"}}', false],
    ['{"scripts":{"start":"node server.js"},"dependencies":{"express":"4"}}', false],
    ['{"scripts":{"dev":"nodemon"},"dependencies":{"fastify":"5"}}', false],
    ['{"scripts":{"dev":"node server.js"},"dependencies":{"express":"4","react":"18"}}', true],
    ['not json', false]
  ])('%s -> %s', (manifest, expected) => {
    expect(isWebProject(manifest)).toBe(expected);
  });
});

describe('apps three folders down', () => {
  it('finds a project at depth 3 and none at depth 4', async () => {
    const fs = tree([n('/repo/packages/sites/web/package.json'), n('/repo/a/b/c/d/package.json')]);

    expect(await appsUnder(n('/repo'), fs.has, fs.dirs, fs.runs)).toEqual([n('/repo/packages/sites/web')]);
  });
});

describe('the app folder the session works in', () => {
  it('moves to the app the plan runs when the session started at the repo root', () => {
    expect(appSwitch(null, 'apps/web')).toBe('apps/web');
  });

  it('stays when the session already works in that app', () => {
    expect(appSwitch('apps/web', 'apps/web')).toBe(null);
  });

  it('stays at the root when the plan runs the root', () => {
    expect(appSwitch(null, '')).toBe(null);
  });
});

describe('the list printed when several apps are found', () => {
  it('names the command that opens each one', () => {
    expect(appListing(['apps/web', 'landing'])).toBe('  npx feega ./apps/web\n  npx feega ./landing');
  });
});
