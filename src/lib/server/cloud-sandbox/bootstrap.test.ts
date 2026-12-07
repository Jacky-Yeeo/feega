import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type Server } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BROWSERS_DIR, changesProbe, SHARE_LIVE, Stage, appOf, baseSetupScript, appProbe, bootstrapScript, bunInstall, hostEnv, hostInstall, failureOf, hostScript, hostRestart, chosenAppOf, seedEnv, stageOf, wakeProbe } from './bootstrap';

const BARE_PATH = { PATH: '/usr/bin:/bin' };
const inTmp = (script: string, dir: string) => script.replaceAll('/vercel', dir);

describe('readiness', () => {
  it('means the host is live on the relay: the bootstrap waits for the share-live line, not for the editor port', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script).toContain(`grep -q '${SHARE_LIVE}'`);
    expect(script.indexOf(`grep -q '${SHARE_LIVE}'`)).toBeLessThan(script.indexOf(`echo ${Stage.Ready}`));
    expect(script).not.toContain('curl -sf http://127.0.0.1');
  });

  it('is probed after a wake from the same line in the fresh host log', () => {
    expect(wakeProbe()).toContain(`grep -q '${SHARE_LIVE}'`);
    expect(wakeProbe()).toContain('echo ready');
  });

  describe('the wake probe against a real host log', () => {
    const DEAD_PID = '2147483646';
    const probeOn = (log: string, pid: string | number = process.pid) => {
      const dir = mkdtempSync(join(tmpdir(), 'wake-'));
      writeFileSync(join(dir, 'feega.log'), log);
      writeFileSync(join(dir, 'feega.pid'), `${pid}\n`);

      return execFileSync('bash', ['-c', inTmp(wakeProbe(), dir)]).toString().trim();
    };

    let listener: Server;
    let appUp = '';

    beforeAll(async () => {
      listener = createServer();
      await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve));
      appUp = `feega: started the dev server (npm run dev); app on http://127.0.0.1:${(listener.address() as { port: number }).port}/\n`;
    });

    afterAll(() => listener.close());

    it('says ready once the share is live and the app answers', () => {
      expect(probeOn(`${appUp}feega: editor ready\nfeega: share live\n`)).toBe('ready');
    });

    it('says ready-no-app when the share is live and the host started no app, never ready', () => {
      expect(probeOn('feega: this repository holds 9 apps: choose one\nfeega: editor ready\nfeega: share live\n')).toBe('ready-no-app');
    });

    it('says ready-no-app when the app was started but nothing listens on its port', () => {
      expect(probeOn('feega: started the dev server (npm run dev); app on http://127.0.0.1:1/\nfeega: share live\n')).toBe('ready-no-app');
    });

    it('says starting while the log still holds the share line of a host that died with the last session', () => {
      expect(probeOn(`${appUp}feega: editor ready\nfeega: share live\n`, DEAD_PID)).toBe('starting');
    });

    it('says starting while neither line is there', () => {
      expect(probeOn('feega: starting its dev server\n')).toBe('starting');
    });

    it('reports the share failure as a failed stage with the line', () => {
      const out = probeOn('feega: editor ready\nfeega: share failed: the relay refused the connection (410)\n');

      expect(failureOf(out)).toEqual({ stage: 'share', reason: 'feega: share failed: the relay refused the connection (410)' });
    });
  });
});

describe('the bootstrap script', () => {
  const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

  it('fetches the tarball of the resolved commit through the brokered GitHub host, with no token in it', () => {
    expect(script).toContain('https://api.github.com/repos/acme/shop/tarball/abc123');
    expect(script).not.toMatch(/Bearer|ghs_|token/i);
  });

  it('inits git with a remote and no credentials, and enables corepack because yarn is not in the image', () => {
    expect(script).toContain('git remote add origin https://github.com/acme/shop.git');
    expect(script).toContain('corepack enable');
  });

  it('installs bun only for a repo that uses it', () => {
    const installs = (files: Record<string, string>) => {
      const dir = mkdtempSync(join(tmpdir(), 'bun-'));
      Object.entries(files).forEach(([name, text]) => writeFileSync(join(dir, name), text));
      const probe = `cd ${dir}\n${bunInstall()}`.replace('npm i -g bun', 'echo INSTALL_BUN');

      return execFileSync('bash', ['-c', probe], { env: BARE_PATH }).toString().includes('INSTALL_BUN');
    };

    expect(installs({ 'bun.lock': '' })).toBe(true);
    expect(installs({ 'bun.lockb': '' })).toBe(true);
    expect(installs({ 'package.json': '{"packageManager":"bun@1.2.0"}' })).toBe(true);
    expect(installs({ 'package.json': '{"name":"x"}', 'package-lock.json': '{}' })).toBe(false);
    expect(installs({ 'package.json': '{"packageManager":"pnpm@9.0.0"}', 'pnpm-lock.yaml': '' })).toBe(false);
    expect(script).toContain(bunInstall());
    expect(script.indexOf(bunInstall())).toBeLessThan(script.indexOf(`echo ${Stage.Starting}`));
  });

  it('marks the stages in the stage file so the status poll can read them', () => {
    expect(script.indexOf(Stage.Installing)).toBeLessThan(script.indexOf(Stage.Starting));
    expect(script).toContain(Stage.Starting);
  });

  it('writes the failure and the last feega line to the stage file when the share never goes live', () => {
    expect(script).toContain("grep -h 'feega:'");
    expect(script.indexOf('failed:$WHY:')).toBeGreaterThan(script.indexOf(`grep -q '${SHARE_LIVE}'`));
    expect(script.indexOf('failed:$WHY:')).toBeLessThan(script.indexOf(`echo ${Stage.Ready}`));
  });

  it('ends on ready-no-app when the share is live and the app is not', () => {
    expect(script).toContain(`echo ${Stage.ReadyNoApp}`);
    expect(script.indexOf('app_state')).toBeGreaterThan(script.indexOf(`grep -q '${SHARE_LIVE}'`));
  });

  it('logs every step to the boot log, so a failure leaves its output behind', () => {
    expect(script).toContain('exec >> /vercel/boot.log 2>&1');
    expect(script.indexOf('exec >>')).toBeLessThan(script.indexOf('npm install --prefix'));
  });

  it('leaves the dependency install to the host, which installs the way local does and diagnoses first', () => {
    expect(script).not.toMatch(/frozen-lockfile|npm ci|pnpm install|yarn install/);
  });

  it('names the step that failed and the last line of the log in the stage file', () => {
    expect(script).toContain('trap \'echo "failed:$STEP:$(last_error)" > /vercel/.feega-stage\' ERR');
    for (const step of ['host', 'tarball', 'start']) {
      expect(script).toContain(`step ${step}`);
    }
  });

  it('stops waiting for the share as soon as the host process is dead, and reports it as a failed start', () => {
    const wait = script.slice(script.indexOf('for i in'), script.indexOf('echo ready'));

    expect(wait).toContain('kill -0 "$(cat /vercel/feega.pid)"');
    expect(wait).toContain('failed:$WHY:');
    expect(wait).toContain('WHY=start');
    expect(wait).toContain('WHY=share');
  });

  it('is valid bash, because the image runs sh as dash and an ERR trap kills the script there at once', () => {
    expect(() => execFileSync('bash', ['-n', '-c', script])).not.toThrow();
    expect(() => execFileSync('bash', ['-n', '-c', hostScript()])).not.toThrow();
  });

  it('refuses a repo or sha that is not plain, since both end up in a shell', () => {
    expect(() => bootstrapScript({ repo: 'acme/shop; rm -rf /', sha: 'abc', hostPackage: 'feega@1' })).toThrow();
    expect(() => bootstrapScript({ repo: 'acme/shop', sha: 'abc; ls', hostPackage: 'feega@1' })).toThrow();
    expect(() => bootstrapScript({ repo: 'acme/shop', sha: 'abc', hostPackage: 'feega@1 && x' })).toThrow();
  });
});

describe('the host script', () => {
  it('starts the host only when it is not already running, so a resume can run it again', () => {
    const text = hostScript();

    expect(text).toContain('kill -0');
    expect(text).toContain('nohup node');
    expect(text).toContain('--no-open');
  });

  it('keeps the pinned host: the host never updates itself in the sandbox', () => {
    expect(hostScript()).toContain('FEEGA_NO_UPDATE=1');
    expect(hostScript()).toContain(`PLAYWRIGHT_BROWSERS_PATH=${BROWSERS_DIR}`);
  });
});

describe('the app folder', () => {
  it('is named to the host so it opens that app of the repository', () => {
    expect(hostScript('apps/web')).toContain('export FEEGA_APP=apps/web');
  });

  it('is remembered in the sandbox, so a wake opens the same app without being told', () => {
    expect(hostScript('apps/web')).toContain('echo apps/web > /vercel/.feega-app');
    expect(hostScript()).toContain('export FEEGA_APP="$(cat /vercel/.feega-app)"');
    expect(hostScript()).not.toContain('> /vercel/.feega-app');
  });

  it('is read back from the remembered file when none is named', () => {
    const dir = mkdtempSync(join(tmpdir(), 'app-file-'));
    writeFileSync(join(dir, '.feega-app'), 'apps/docs\n');
    const run = (script: string) => execFileSync('bash', ['-c', `${inTmp(script, dir).split('\n').filter((l) => l.includes('FEEGA_APP') || l.includes('feega-app')).join('\n')}\necho "[$FEEGA_APP]"`]).toString().trim();

    expect(run(hostScript())).toBe('[apps/docs]');
  });

  it('can be the repository root itself, which forgets the remembered app and names none', () => {
    const text = hostScript('');

    expect(text).toContain(': > /vercel/.feega-app');
    expect(text).not.toContain('export FEEGA_APP');
    expect(text).toContain('unset FEEGA_APP');
  });

  it('is read from a choice: . is the root, a plain folder is itself, anything else is none', () => {
    expect(chosenAppOf('.')).toBe('');
    expect(chosenAppOf('./apps/web')).toBe('apps/web');
    expect(chosenAppOf('../x')).toBeNull();
    expect(chosenAppOf('')).toBeNull();
  });

  it('is passed through the bootstrap to the host', () => {
    expect(bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9', appDir: 'apps/web' })).toContain('export FEEGA_APP=apps/web');
  });

  it('is refused when it is not a plain folder, since it ends up in a shell', () => {
    for (const bad of ['../etc', 'a; ls', '/abs', 'a b', '$(x)']) {
      expect(() => hostScript(bad)).toThrow();
    }
  });

  it('restarts the host: stops the running one, then starts it on the app', () => {
    const text = hostRestart('apps/docs');

    expect(text.indexOf('kill ')).toBeLessThan(text.indexOf('nohup node'));
    expect(text).toContain('rm -f /vercel/feega.pid');
    expect(text.indexOf('rm -f /vercel/feega.log')).toBeLessThan(text.indexOf('kill '));
    expect(text).toContain('export FEEGA_APP=apps/docs');
    expect(() => execFileSync('bash', ['-n', '-c', text])).not.toThrow();
  });
});

describe('the host environment', () => {
  it('carries the share session, the host token, the project id and the cloud-sandbox host', () => {
    const env = hostEnv({ sid: 'abc123', hostToken: 'tok', url: 'https://oh.feega.app/s/abc123', expiresAt: '2026-12-05T10:00:00Z', project: 'p1' });

    expect(env).toEqual({ FEEGA_SHARE_SID: 'abc123', FEEGA_SHARE_HOST_TOKEN: 'tok', FEEGA_SHARE_URL: 'https://oh.feega.app/s/abc123', FEEGA_SHARE_EXPIRES_AT: '2026-12-05T10:00:00Z', FEEGA_CLOUD_PROJECT: 'p1', FEEGA_HOST: 'cloud-sandbox' });
  });
});

describe('the stage file', () => {
  it('reads a failure with its stage and the reason', () => {
    expect(stageOf('failed:share:feega: share failed: nope\n')).toBe(Stage.Failed);
    expect(failureOf('failed:share:feega: share failed: nope\n')).toEqual({ stage: 'share', reason: 'feega: share failed: nope' });
    expect(failureOf('failed')).toEqual({ stage: 'bootstrap', reason: '' });
    expect(failureOf('ready')).toBeNull();
  });

  it('is read as a stage, and anything else is unknown', () => {
    expect(stageOf('ready\n')).toBe(Stage.Ready);
    expect(stageOf(' installing ')).toBe(Stage.Installing);
    expect(stageOf('')).toBeNull();
    expect(stageOf('weird')).toBeNull();
  });

  it('reads ready-no-app as its own stage', () => {
    expect(stageOf('ready-no-app\n')).toBe(Stage.ReadyNoApp);
    expect(failureOf('ready-no-app')).toBeNull();
  });
});

describe('the app probe', () => {
  it('is valid bash', () => {
    expect(() => execFileSync('bash', ['-n', '-c', appProbe()])).not.toThrow();
  });

  it('reads the host log for the app it started, and skips the lines that say nothing about a failure', () => {
    expect(appProbe()).toContain('started the dev server');
    expect(appProbe()).toContain('/dev/tcp/127.0.0.1');
    expect(appProbe()).toContain(`-e '${SHARE_LIVE}'`);
  });

  it('reads up, and down with the reason the host gave', () => {
    expect(appOf('up\n')).toEqual({ state: 'up', reason: null, apps: [], env: [] });
    expect(appOf('down:feega: No dev script in package.json (scripts: build).\n')).toEqual({ state: 'down', reason: 'feega: No dev script in package.json (scripts: build).', apps: [], env: [] });
    expect(appOf('starting\n')).toEqual({ state: 'starting', reason: null, apps: [], env: [] });
    expect(appOf('down:feega: this repository holds 2 apps: choose one\napps:apps/web:next,apps/docs:astro\n')).toEqual({ state: 'down', reason: 'feega: this repository holds 2 apps: choose one', apps: [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }], env: [] });
    expect(appOf('')).toBeNull();
    expect(appOf('weird')).toBeNull();
  });
});


describe('the host install', () => {
  const install = (marker: string | null) => {
    const dir = mkdtempSync(join(tmpdir(), 'host-'));
    mkdirSync(`${dir}/feegahost`);
    if (marker !== null) {
      writeFileSync(`${dir}/feegahost/.package`, marker);
    }
    const text = inTmp(hostInstall('feega@0.5.9'), dir);
    const out = execFileSync('bash', ['-c', `npm() { echo NPM_RAN; }\n${text}\ncat ${dir}/feegahost/.package`]).toString();

    return { ran: out.includes('NPM_RAN'), marker: out.trim().split('\n').pop() };
  };

  it('is skipped when the image already holds the pinned host', () => {
    expect(install('feega@0.5.9').ran).toBe(false);
  });

  it('runs when the host is missing or another version, and records the pin', () => {
    expect(install(null)).toEqual({ ran: true, marker: 'feega@0.5.9' });
    expect(install('feega@0.4.0')).toEqual({ ran: true, marker: 'feega@0.5.9' });
  });

  it('runs in the background while the repo downloads, and is awaited before the dev server starts', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });
    const job = script.indexOf('HOST_JOB=$!');

    expect(job).toBeGreaterThan(-1);
    expect(job).toBeLessThan(script.indexOf('curl -fsSL'));
    expect(script.indexOf('wait $HOST_JOB')).toBeGreaterThan(script.indexOf('tar xzf'));
    expect(script.indexOf('wait $HOST_JOB')).toBeLessThan(script.indexOf(`echo ${Stage.Starting}`));
  });
});

describe('the base image setup', () => {
  it('installs what a boot would: corepack, bun and the pinned host with its marker', () => {
    const script = baseSetupScript('feega@0.5.9');

    expect(script).toContain('corepack enable');
    expect(script).toContain('npm i -g bun');
    expect(script).toContain(hostInstall('feega@0.5.9'));
    expect(() => execFileSync('bash', ['-n', '-c', script])).not.toThrow();
  });

  it('installs the headless browser a screenshot renders with, pinned, in the folder the host looks in', () => {
    const script = baseSetupScript('feega@0.5.9');

    expect(script).toContain(`PLAYWRIGHT_BROWSERS_PATH=${BROWSERS_DIR}`);
    expect(script).toMatch(/playwright-core@\d+\.\d+\.\d+ install chromium-headless-shell/);
    expect(script).toContain('apt-get install');
    expect(script).toContain('libnss3');
    expect(script).toContain('fontconfig');
  });

  it('installs what node-gyp needs, since a native dependency such as node-pty cannot install without it', () => {
    const script = baseSetupScript('feega@0.5.9');

    for (const tool of ['python3', 'make', 'g++']) {
      expect(script).toMatch(new RegExp(`apt-get install[^\\n]* ${tool.replace('+', '\\+')}( |$)`, 'm'));
    }
  });

  it('leaves no package lists behind, to keep the image small', () => {
    expect(baseSetupScript('feega@0.5.9')).toContain('rm -rf /var/lib/apt/lists/*');
  });

  it('refuses a host that is not an exact version, since the snapshot would freeze whatever latest was that day', () => {
    expect(() => baseSetupScript('feega@latest')).toThrow();
    expect(() => baseSetupScript('/vercel/feega-host.tgz')).toThrow();
    expect(() => baseSetupScript('feega@0.5')).toThrow();
  });
});

describe('bun in the image', () => {
  it('is not installed again when it is already there', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bun-'));
    writeFileSync(join(dir, 'bun.lock'), '');
    const probe = (bin: string) => `cd ${dir}\n${bin}\n${bunInstall()}`.replace('npm i -g bun', 'echo INSTALL_BUN');

    expect(execFileSync('bash', ['-c', probe('bun() { :; }')], { env: BARE_PATH }).toString()).not.toContain('INSTALL_BUN');
    expect(execFileSync('bash', ['-c', probe('')], { env: BARE_PATH }).toString()).toContain('INSTALL_BUN');
  });
});


describe('seeding the environment from the example file', () => {
  const seed = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'env-'));
    mkdirSync(join(dir, 'app'));
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(join(dir, 'app', path, '..'), { recursive: true });
      writeFileSync(join(dir, 'app', path), body);
    }
    execFileSync('bash', ['-c', `set -e\ncd ${dir}/app\n${inTmp(seedEnv(), dir)}`]);

    return { read: (path: string) => readFileSync(join(dir, 'app', path), 'utf8'), has: (path: string) => existsSync(join(dir, 'app', path)), report: () => readFileSync(join(dir, '.feega-env'), 'utf8').trim() };
  };

  it('copies .env.example to .env when there is no .env', () => {
    const out = seed({ '.env.example': 'A=1\nSECRET=\n' });

    expect(out.read('.env')).toBe('A=1\nSECRET=\n');
  });

  it('reports the variables that are still empty', () => {
    expect(seed({ '.env.example': 'A=1\nSECRET=\nTOKEN=""\nNAME=\'\'\n# NOTE=\nB=x # c\n' }).report()).toBe('NAME\nSECRET\nTOKEN');
  });

  it('seeds each app of a monorepo from its own example', () => {
    const out = seed({ 'apps/web/.env.example': 'WEB_KEY=\n', 'apps/docs/.env.sample': 'DOCS_KEY=\n' });

    expect(out.has('apps/web/.env')).toBe(true);
    expect(out.has('apps/docs/.env')).toBe(true);
    expect(out.report()).toBe('DOCS_KEY\nWEB_KEY');
  });

  it('never overwrites a .env or .env.local the repository ships', () => {
    const out = seed({ '.env.example': 'A=\n', '.env': 'REAL=1\n' });

    expect(out.read('.env')).toBe('REAL=1\n');
    expect(seed({ '.env.example': 'A=\n', '.env.local': 'X=1\n' }).has('.env')).toBe(false);
  });

  it('leaves node_modules alone, and a repo with no example reports nothing', () => {
    expect(seed({ 'node_modules/p/.env.example': 'K=\n' }).has('node_modules/p/.env')).toBe(false);
    expect(seed({ 'package.json': '{}' }).report()).toBe('');
  });

  it('runs before the host starts', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script.indexOf('.feega-env')).toBeGreaterThan(script.indexOf('tar xzf'));
    expect(script.indexOf('.feega-env')).toBeLessThan(script.indexOf('nohup node'));
  });
});

describe('the app probe against a real host log', () => {
  const probeOn = (log: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'app-'));
    writeFileSync(join(dir, 'feega.log'), log);

    return execFileSync('bash', ['-c', inTmp(appProbe(), dir)]).toString();
  };

  it('says the apps to choose from, and does not take that line for the reason', () => {
    const out = probeOn('feega: this repository holds 2 apps: choose one\nfeega: apps: apps/web:next,apps/docs:astro\nfeega: share live\n');

    expect(appOf(out)).toEqual({ state: 'down', reason: 'feega: this repository holds 2 apps: choose one', apps: [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }], env: [] });
  });

  it('lists the variables left empty, for the page to say', () => {
    const dir = mkdtempSync(join(tmpdir(), 'app-'));
    writeFileSync(join(dir, 'feega.log'), 'feega: No dev script\nfeega: share live\n');
    writeFileSync(join(dir, '.feega-env'), 'AUTH_SECRET\nSTRIPE_KEY\n');
    const out = execFileSync('bash', ['-c', inTmp(appProbe(), dir)]).toString();

    expect(appOf(out)).toMatchObject({ state: 'down', env: ['AUTH_SECRET', 'STRIPE_KEY'] });
  });

  it('says starting while the host has not shared yet, as after a restart on another app', () => {
    expect(appOf(probeOn('feega: editing /vercel/app\nfeega: starting its dev server\n'))).toEqual({ state: 'starting', reason: null, apps: [], env: [] });
  });
});

describe('the unsaved changes probe against a real folder', () => {
  const BEFORE = new Date('2026-01-01T00:00:00Z');
  const AFTER = new Date('2026-01-02T00:00:00Z');

  const world = () => {
    const dir = mkdtempSync(join(tmpdir(), 'changes-'));
    mkdirSync(join(dir, 'app', 'src'), { recursive: true });
    mkdirSync(join(dir, 'app', 'node_modules', 'x'), { recursive: true });
    writeFileSync(join(dir, '.feega-baseline'), '');
    utimesSync(join(dir, '.feega-baseline'), AFTER, AFTER);

    return dir;
  };

  const count = (dir: string) => Number(execFileSync('bash', ['-c', inTmp(changesProbe(), dir)]).toString().trim());
  const write = (path: string, when: Date) => {
    writeFileSync(path, 'x');
    utimesSync(path, when, when);
  };

  it('is zero when nothing was touched since the baseline', () => {
    const dir = world();
    write(join(dir, 'app', 'src', 'a.ts'), BEFORE);

    expect(count(dir)).toBe(0);
  });

  it('counts a file written after the baseline', () => {
    const dir = world();
    write(join(dir, 'app', 'src', 'a.ts'), AFTER);
    write(join(dir, 'app', 'src', 'b.ts'), new Date(AFTER.getTime() + 1000));

    expect(count(dir)).toBe(1);
  });

  it('ignores generated folders such as node_modules', () => {
    const dir = world();
    write(join(dir, 'app', 'node_modules', 'x', 'i.js'), new Date(AFTER.getTime() + 1000));

    expect(count(dir)).toBe(0);
  });

  it('cannot tell without a baseline, so it protects the work', () => {
    const dir = world();
    rmSync(join(dir, '.feega-baseline'));

    expect(count(dir)).toBe(1);
  });

  it('is written once the install is done, right before the host starts', () => {
    const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });

    expect(script.indexOf('touch /vercel/.feega-baseline')).toBeGreaterThan(script.indexOf('corepack enable'));
    expect(script.indexOf('touch /vercel/.feega-baseline')).toBeLessThan(script.indexOf('nohup node'));
  });
});
