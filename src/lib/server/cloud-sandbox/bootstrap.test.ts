import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHARE_LIVE, Stage, appOf, baseSetupScript, appProbe, bootstrapScript, bunInstall, hostEnv, hostInstall, failureOf, hostScript, stageOf, wakeProbe } from './bootstrap';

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
    const probeOn = (log: string) => {
      const dir = mkdtempSync(join(tmpdir(), 'wake-'));
      writeFileSync(join(dir, 'feega.log'), log);

      return execFileSync('bash', ['-c', inTmp(wakeProbe(), dir)]).toString().trim();
    };

    it('says ready once the share is live', () => {
      expect(probeOn('feega: editor ready\nfeega: share live\n')).toBe('ready');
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
  });
});

describe('the host environment', () => {
  it('carries the share session, the host token and the project id, nothing else of ours', () => {
    const env = hostEnv({ sid: 'abc123', hostToken: 'tok', url: 'https://oh.feega.app/s/abc123', expiresAt: '2026-12-05T10:00:00Z', project: 'p1' });

    expect(env).toEqual({ FEEGA_SHARE_SID: 'abc123', FEEGA_SHARE_HOST_TOKEN: 'tok', FEEGA_SHARE_URL: 'https://oh.feega.app/s/abc123', FEEGA_SHARE_EXPIRES_AT: '2026-12-05T10:00:00Z', FEEGA_CLOUD_PROJECT: 'p1' });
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
    expect(appOf('up\n')).toEqual({ state: 'up', reason: null });
    expect(appOf('down:feega: No dev script in package.json (scripts: build).\n')).toEqual({ state: 'down', reason: 'feega: No dev script in package.json (scripts: build).' });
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

