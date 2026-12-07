import { chmod, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { install, startDev, stopSpawned, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const LAUNCHER = mkdtempSync(join(tmpdir(), 'feega-launcher-'));
const HOST_TOKEN_VAR = 'FEEGA_SHARE_HOST_TOKEN';
const PROJECT_VAR = 'DATABASE_URL';
const savedPath = process.env.PATH;

const hooks = (policy = InstallPolicy.Skip) => ({ log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install: policy, signal: new AbortController().signal }) satisfies StartHooks;

beforeEach(() => {
  process.env[HOST_TOKEN_VAR] = 'host-secret';
  process.env.FEEGA_WEB_URL = 'https://oh.feega.app';
  process.env[PROJECT_VAR] = 'postgres://app';
});

afterEach(() => {
  delete process.env[HOST_TOKEN_VAR];
  delete process.env.FEEGA_WEB_URL;
  delete process.env[PROJECT_VAR];
  process.env.PATH = savedPath;
  stopSpawned();
});

async function eventually(read: () => Promise<string>): Promise<string> {
  for (let waited = 0; waited < 5000; waited += 50) {
    const text = await read().catch(() => '');
    if (text) {
      return text;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error('timed out');
}

describe.skipIf(process.platform === 'win32')('what the app and its install step can read of the host', () => {
  it('keeps the host token out of the dev server and leaves project variables in', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-env-'));
    const dump = join(root, 'env.json');
    mkdirSync(join(root, 'node_modules'));
    writeFileSync(join(root, 'server.js'), `require('fs').writeFileSync(${JSON.stringify(dump)}, JSON.stringify(process.env));\nrequire('http').createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<h1>hi</h1>')}).listen(process.env.PORT,'127.0.0.1')`);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'svc', scripts: { dev: 'node server.js' } }));

    await startDev(root, LAUNCHER, hooks());
    const seen = JSON.parse(await eventually(() => readFile(dump, 'utf8')));

    expect(seen[PROJECT_VAR]).toBe('postgres://app');
    expect(seen).not.toHaveProperty(HOST_TOKEN_VAR);
    expect(seen).not.toHaveProperty('FEEGA_WEB_URL');
  });

  it('keeps the host token out of the install step', async () => {
    const bin = await mkdtemp(join(tmpdir(), 'feega-npm-'));
    const dump = join(bin, 'env.json');
    await writeFile(join(bin, 'npm'), `#!/usr/bin/env node\nrequire('fs').writeFileSync(${JSON.stringify(dump)}, JSON.stringify(process.env));\n`);
    await chmod(join(bin, 'npm'), 0o755);
    process.env.PATH = `${bin}${delimiter}${savedPath}`;

    await install(bin, ['npm', 'install'], hooks(InstallPolicy.Auto));
    const seen = JSON.parse(await readFile(dump, 'utf8'));

    expect(seen[PROJECT_VAR]).toBe('postgres://app');
    expect(seen).not.toHaveProperty(HOST_TOKEN_VAR);
  });
});
