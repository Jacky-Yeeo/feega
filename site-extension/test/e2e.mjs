import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [builtDir] = process.argv.slice(2);
const SITE_PORT = 4801;
const TARGET_PORT = 4802;
const STUDIO = 'http://127.0.0.1:4810';
const API = `http://127.0.0.1:${TARGET_PORT}`;
const SITE_ORIGIN = `http://127.0.0.1:${SITE_PORT}`;
const REPO = 'andreabuttarelli/feega-ext-sandbox';
const BRANCH = 'main';
const SHOTS = join(process.env.HOME, 'Documents/feega-media/feega-studio');
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const EXT = join(mkdtempSync(join(tmpdir(), 'feega-extcopy-')), 'ext');
cpSync(DIST, EXT, { recursive: true });
const TOOL = fileURLToPath(new URL('../dist-tools/local-target.mjs', import.meta.url));
const ghJson = (path) => JSON.parse(execFileSync('gh', ['api', path]).toString());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(SHOTS, { recursive: true });
const failures = [];
const check = (name, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) failures.push(name);
};
const BASELINE = '48d90d63734b6b968201d487333b115a841a2c6c';
const resetRepo = () => execFileSync('gh', ['api', '-X', 'PATCH', `repos/${REPO}/git/refs/heads/${BRANCH}`, '-f', `sha=${BASELINE}`, '-F', 'force=true']);
resetRepo();
const token = execFileSync('gh', ['auth', 'token']).toString().trim();
const env = { ...process.env, GH_TOKEN: token, FEEGA_STUDIO_ALLOW_PRIVATE_SITES: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };

const siteDir = mkdtempSync(join(tmpdir(), 'feega-site-'));
cpSync(builtDir, siteDir, { recursive: true });
const tag = `<script src="${STUDIO}/feega-site.js" defer></script>`;
const inject = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) inject(path);
    else if (entry.name.endsWith('.html')) writeFileSync(path, readFileSync(path, 'utf8').replace('</body>', `${tag}</body>`));
  }
};
inject(siteDir);
const server = spawn('python3', ['-m', 'http.server', String(SITE_PORT), '--bind', '127.0.0.1', '--directory', siteDir], { stdio: 'ignore' });
const target = spawn('node', [TOOL, `--port=${TARGET_PORT}`, '--as=bea@client.test'], { stdio: 'inherit', env });
await wait(1500);

const sessionOf = async (email) => (await (await fetch(`${API}/__test/session?as=${email}`)).json());
async function signInAs(ctx, email) {
  const session = await sessionOf(email);
  const value = `base64-${Buffer.from(JSON.stringify({ access_token: session.access_token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: session.user })).toString('base64url')}`;
  await ctx.clearCookies();
  await ctx.addCookies([{ name: 'sb-127-auth-token', value, domain: '127.0.0.1', path: '/' }]);
}

const videoDir = mkdtempSync(join(tmpdir(), 'feega-video-'));
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'feega-ext-')), {
  headless: false,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } }
});
try {
  const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const extId = new URL(worker.url()).host;

  await signInAs(ctx, 'ada@agency.test');
  const agency = await ctx.newPage();
  await agency.goto(`${STUDIO}/app/sites`);
  await agency.waitForSelector('[data-testid="team-github"]');
  await agency.waitForSelector('[data-testid="connect-github"]');
  await agency.screenshot({ path: join(SHOTS, '01-agency-sites-github-not-connected.png') });
  check('agency sees the connect GitHub button', await agency.locator('[data-testid="connect-github"]').isVisible());
  await fetch(`${API}/__test/github`, { method: 'POST', body: JSON.stringify({ login: true }) });
  await agency.reload();
  await agency.waitForSelector('[data-testid="github-connected"]');
  await agency.fill('input[name="origin"]', SITE_ORIGIN);
  await agency.fill('input[name="repo"]', REPO);
  await agency.fill('input[name="branch"]', BRANCH);
  await agency.screenshot({ path: join(SHOTS, '02-agency-connected-register-site.png') });
  await agency.click('[data-testid="site-form"] button[type="submit"]');
  await agency.waitForSelector('[data-testid="site-row"]');
  await agency.screenshot({ path: join(SHOTS, '03-agency-site-registered.png') });
  check('agency registered the site', (await agency.locator('[data-testid="site-row"]').count()) === 1);
  await agency.close();

  await signInAs(ctx, 'bea@client.test');
  const studio = await ctx.newPage();
  await studio.goto(`${STUDIO}/app`);
  await studio.waitForURL(/\/studio\/127\.0\.0\.1:4801/, { timeout: 20000 });
  check('a client opening the dashboard lands in Studio', true);
  await studio.waitForSelector('[data-testid="collection-page"]', { timeout: 30000 });
  await studio.waitForSelector('[data-testid="preview-frame"]');
  const frame = studio.frameLocator('[data-testid="preview-frame"]');
  await frame.locator('[data-feega="editable"], [data-feega="shared"]').first().waitFor({ state: 'attached', timeout: 30000 });
  await studio.waitForTimeout(500);
  await studio.screenshot({ path: join(SHOTS, '04-client-studio-home.png') });
  check('the live page is previewed with editable texts highlighted', (await frame.locator('[data-feega]').count()) > 3);

  const heading = frame.locator('h1[data-feega]').first();
  const headingText = (await heading.textContent()).trim();
  await heading.click();
  await studio.waitForTimeout(300);
  const focused = await studio.evaluate(() => document.activeElement?.value ?? '');
  check('clicking a text in the page focuses its field in the panel', focused.trim() === headingText);
  await studio.screenshot({ path: join(SHOTS, '05-click-text-selects-field.png') });

  const editedHeading = `${headingText} Studio`;
  await studio.keyboard.press('End');
  await studio.keyboard.type(' Studio', { delay: 30 });
  await studio.waitForTimeout(300);
  check('typing in the panel updates the page live', (await frame.locator('h1').first().textContent()).includes('Studio'));
  await studio.screenshot({ path: join(SHOTS, '06-live-draft.png') });
  await studio.keyboard.press('Tab');
  await studio.waitForSelector('[data-testid="page-dot"][data-status="draft"]');
  check('the page shows a draft dot and one change', (await studio.textContent('[data-testid="change-count"]')).startsWith('1 '));

  const before = ghJson(`repos/${REPO}/commits/${BRANCH}`).sha;
  await studio.click('[data-testid="publish"]');
  await studio.waitForSelector('[data-testid="send-message"]', { timeout: 30000 });
  await studio.screenshot({ path: join(SHOTS, '07-sent.png') });
  const commit = ghJson(`repos/${REPO}/commits/${BRANCH}`);
  check('Publish moved the branch with one commit', commit.sha !== before);
  check('the commit names the client editor', /Feega-Editor: bea <bea@client\.test>/.test(commit.commit.message));
  check('the commit changed the page source', commit.files.some((file) => /index\.astro|Hero|pages/.test(file.filename)));
  console.log('commit', `https://github.com/${REPO}/commit/${commit.sha}`);

  const nav = studio.locator('[data-testid="collection-page"]', { hasText: 'About' }).first();
  await nav.click();
  await studio.waitForTimeout(1500);
  await studio.screenshot({ path: join(SHOTS, '08-another-page.png') });

  resetRepo();
  await worker.evaluate(({ port }) => chrome.storage.local.set({ 'feega-site-editor': { target: `http://127.0.0.1:${port}`, key: '' } }), { port: TARGET_PORT });
  const live = await ctx.newPage();
  await live.goto(`${SITE_ORIGIN}/`);
  const tabId = await worker.evaluate(async (origin) => (await chrome.tabs.query({ url: `${origin}/*` }))[0].id, SITE_ORIGIN);
  await worker.evaluate(({ origin }) => chrome.runtime.getManifest() && true, { origin: SITE_ORIGIN });
  const panel = await ctx.newPage();
  panel.on('console', (m) => console.log('panel:', m.text().slice(0, 200)));
  panel.on('pageerror', (e) => console.log('panel error:', e.message.slice(0, 300)));
  await panel.setViewportSize({ width: 400, height: 860 });
  await panel.goto(`chrome-extension://${extId}/sidepanel.html?tab=${tabId}`);
  await panel.waitForSelector('[data-testid="sign-in"]');
  await panel.screenshot({ path: join(SHOTS, '09-extension-signed-out.png') });
  await panel.click('[data-testid="sign-in"]');
  await panel.waitForSelector('[data-testid="cms-site"]', { timeout: 30000 });
  await live.waitForSelector('[data-feega]', { state: 'attached', timeout: 30000 });
  await live.bringToFront();
  await live.screenshot({ path: join(SHOTS, '10-extension-live-page-overlay.png') });
  const liveHeading = live.locator('h1[data-feega]').first();
  const liveText = (await liveHeading.textContent()).trim();
  await liveHeading.click();
  await panel.bringToFront();
  await panel.waitForTimeout(400);
  check('clicking a text on the live page selects its field in the side panel', (await panel.evaluate(() => document.activeElement?.value ?? '')).trim() === liveText);
  await panel.keyboard.press('End');
  await panel.keyboard.type(' Panel', { delay: 30 });
  await panel.waitForTimeout(300);
  check('typing in the side panel updates the live page', (await live.locator('h1').first().textContent()).includes('Panel'));
  await panel.keyboard.press('Tab');
  await panel.screenshot({ path: join(SHOTS, '11-extension-panel-editing.png') });
  const beforePanel = ghJson(`repos/${REPO}/commits/${BRANCH}`).sha;
  await panel.click('[data-testid="publish"]');
  await panel.waitForSelector('[data-testid="send-message"]', { timeout: 30000 });
  await panel.screenshot({ path: join(SHOTS, '12-extension-sent.png') });
  const second = ghJson(`repos/${REPO}/commits/${BRANCH}`);
  check('the side panel Publish also commits to the sandbox repo', second.sha !== beforePanel && /Feega-Editor: bea/.test(second.commit.message));
  console.log('commit', `https://github.com/${REPO}/commit/${second.sha}`);
} finally {
  await ctx.close();
  server.kill();
  target.kill();
}
for (const file of readdirSync(videoDir)) {
  renameSync(join(videoDir, file), join(SHOTS, `flow-${file}`));
}
console.log(failures.length ? `FAILED: ${failures.join(', ')}` : 'ALL PASSED');
process.exit(failures.length ? 1 : 0);
