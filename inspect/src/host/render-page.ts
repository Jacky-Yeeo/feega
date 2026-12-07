import { spawn } from 'node:child_process';
import { readFile, readdir, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Viewport } from '../../../packages/share-protocol/src/ask';
import type { Rendered } from './share/host-answers';

type Frame = { width: number; height: number; agent?: string };

type Ran = { code: number; err: string };

export type RenderDeps = {
  appUrl: () => string | null;
  browser: () => Promise<string | null>;
  run: (command: string, args: string[]) => Promise<Ran>;
  read: (file: string) => Promise<Buffer>;
  scratch: () => string;
};

const MOBILE_AGENT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const SETTLE_MS = 6000;
const KILL_AFTER_MS = 40_000;
const SEARCH_DEPTH = 3;
const BROWSER_ENV = 'FEEGA_CHROMIUM';
const BROWSERS_PATH_ENV = 'PLAYWRIGHT_BROWSERS_PATH';
const BROWSER_BINARIES: readonly string[] = ['chrome-headless-shell', 'headless_shell'];
const NO_BROWSER = 'No headless browser is installed here, so the page cannot be rendered.';
const NO_SERVER = 'The dev server is not running.';
const WRONG_ROUTE = 'The route must be a path of the app, like /about.';
const LAST_LINE = /[^\n]+(?=\n*$)/;

const FRAMES: Record<Viewport, Frame> = {
  [Viewport.Desktop]: { width: 1280, height: 800 },
  [Viewport.Mobile]: { width: 390, height: 844, agent: MOBILE_AGENT }
};

export async function browserIn(root: string, list: (dir: string) => Promise<string[]>, depth = SEARCH_DEPTH): Promise<string | null> {
  const names = await list(root);
  const direct = names.find((name) => BROWSER_BINARIES.includes(name));
  if (direct) {
    return join(root, direct);
  }
  if (depth === 0) {
    return null;
  }

  for (const name of names) {
    const found = await browserIn(join(root, name), list, depth - 1);
    if (found) {
      return found;
    }
  }

  return null;
}

const listed = (dir: string): Promise<string[]> => readdir(dir).catch(() => []);

export async function installedBrowser(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  if (env[BROWSER_ENV]) {
    return env[BROWSER_ENV] as string;
  }

  return browserIn(env[BROWSERS_PATH_ENV] ?? join(homedir(), '.cache', 'ms-playwright'), listed);
}

export function runBrowser(command: string, args: string[]): Promise<Ran> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), KILL_AFTER_MS);

    child.stderr.on('data', (chunk) => (err += String(chunk)));
    child.on('error', (failure) => (clearTimeout(timer), resolve({ code: 1, err: failure.message })));
    child.on('close', (code) => (clearTimeout(timer), resolve({ code: code ?? 1, err })));
  });
}

const flagsOf = (frame: Frame, file: string): string[] => [
  '--headless',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  `--window-size=${frame.width},${frame.height}`,
  `--virtual-time-budget=${SETTLE_MS}`,
  `--screenshot=${file}`,
  ...(frame.agent ? [`--user-agent=${frame.agent}`] : [])
];

function urlOf(base: string, route: string): string | null {
  const url = new URL(route, base);

  return url.origin === new URL(base).origin ? url.href : null;
}

export const realRender = (appUrl: () => string | null): RenderDeps => ({
  appUrl,
  browser: installedBrowser,
  run: runBrowser,
  read: readFile,
  scratch: () => join(tmpdir(), `feega-shot-${process.pid}-${Date.now()}.png`)
});

export function pageRenderer({ appUrl, browser, run, read, scratch }: RenderDeps) {
  return async (route: string, viewport: Viewport): Promise<Rendered> => {
    const base = appUrl();
    if (!base) {
      return { error: NO_SERVER };
    }
    const url = urlOf(base, route);
    if (!url) {
      return { error: WRONG_ROUTE };
    }
    const binary = await browser();
    if (!binary) {
      return { error: NO_BROWSER };
    }

    const file = scratch();
    const ran = await run(binary, [...flagsOf(FRAMES[viewport], file), url]);
    const png = ran.code === 0 ? await read(file).catch(() => null) : null;
    await rm(file, { force: true }).catch(() => undefined);

    return png ? { png: png.toString('base64') } : { error: `The browser could not render ${route}: ${LAST_LINE.exec(ran.err.trim())?.[0] ?? `exit ${ran.code}`}.` };
  };
}
