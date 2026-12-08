import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_PORT = 4821;
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const siteDir = mkdtempSync(join(tmpdir(), 'feega-smoke-site-'));
writeFileSync(join(siteDir, 'index.html'), '<!doctype html><title>Smoke</title><h1>Hello</h1>');
const server = spawn('python3', ['-m', 'http.server', String(SITE_PORT), '--bind', '127.0.0.1', '--directory', siteDir], { stdio: 'ignore' });
await new Promise((resolve) => setTimeout(resolve, 1000));

const errors = [];
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'feega-smoke-')), {
  headless: false,
  args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`]
});
try {
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const extId = new URL(worker.url()).host;
  const site = await ctx.newPage();
  await site.goto(`http://127.0.0.1:${SITE_PORT}/`);
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1/*' }))[0]?.id ?? (await chrome.tabs.query({}))[0].id);
  await worker.evaluate(() => {
    globalThis.launched = [];
    chrome.identity.launchWebAuthFlow = async ({ url }) => (globalThis.launched.push(url), undefined);
    return chrome.storage.local.set({ 'feega-site-editor': { target: 'http://127.0.0.1:4822', key: '' } });
  });
  const panel = await ctx.newPage();
  panel.on('pageerror', (error) => errors.push(error.message));
  panel.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await panel.goto(`chrome-extension://${extId}/sidepanel.html?tab=${tabId}`);
  await panel.waitForSelector('body *', { timeout: 10000 });
  await panel.waitForTimeout(1500);
  const launched = await worker.evaluate(() => globalThis.launched);
  if (launched.length !== 1 || !launched[0].startsWith('http://127.0.0.1:4822/cli/callback?') || !launched[0].includes('cli_state=ext.')) {
    errors.push(`signed-out panel did not go straight to the sign-in page: ${JSON.stringify(launched)}`);
  }
  if ((await panel.locator('[data-testid="sign-in"]').count()) > 0) {
    errors.push('signed-out explainer is still shown');
  }
  console.log(`panel text: ${(await panel.innerText('body')).slice(0, 120).replace(/\n/g, ' | ')}`);
} finally {
  await ctx.close();
  server.kill();
}
console.log(errors.length ? `FAILED: ${errors.join(' / ')}` : 'SMOKE PASSED');
process.exit(errors.length ? 1 : 0);
