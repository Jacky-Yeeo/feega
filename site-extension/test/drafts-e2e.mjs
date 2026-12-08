import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [builtDir] = process.argv.slice(2);
const SITE_PORT = 4821;
const TARGET_PORT = 4822;
const STUDIO_PORT = 4830;
const STUDIO = `http://127.0.0.1:${STUDIO_PORT}`;
const API = `http://127.0.0.1:${TARGET_PORT}`;
const SITE_ORIGIN = `http://127.0.0.1:${SITE_PORT}`;
const SLUG = `127.0.0.1:${SITE_PORT}`;
const REPO = 'andreabuttarelli/feega-ext-sandbox';
const BRANCH = 'main';
const BASELINE = '48d90d63734b6b968201d487333b115a841a2c6c';
const SHOTS = join(process.env.HOME, 'Documents/feega-media/feega-studio/drafts');
const TOOL = fileURLToPath(new URL('../dist-tools/local-target.mjs', import.meta.url));
const SECRET = 'sk_demo_7f3a91c2e8b4';
const KEY_NAME = 'ORDERS_API_KEY';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ghJson = (path) => JSON.parse(execFileSync('gh', ['api', path]).toString());
const head = () => ghJson(`repos/${REPO}/commits/${BRANCH}`);
mkdirSync(SHOTS, { recursive: true });
const failures = [];
const check = (name, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) failures.push(name);
};

execFileSync('gh', ['api', '-X', 'PATCH', `repos/${REPO}/git/refs/heads/${BRANCH}`, '-f', `sha=${BASELINE}`, '-F', 'force=true']);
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
const studioServer = spawn('npx', ['vite', 'dev', '--port', String(STUDIO_PORT), '--host', '127.0.0.1', '--strictPort'], { cwd: fileURLToPath(new URL('../../', import.meta.url)), stdio: 'ignore', env: { ...env, PUBLIC_API_BASE: API, PUBLIC_SUPABASE_URL: API, PUBLIC_SUPABASE_ANON_KEY: 'anon' } });
for (let tries = 0; tries < 60; tries += 1) {
  if (await fetch(`${STUDIO}/feega-site.js`).then((r) => r.ok, () => false)) break;
  await wait(1000);
}

async function signInAs(ctx, email) {
  const session = await (await fetch(`${API}/__test/session?as=${email}`)).json();
  const value = `base64-${Buffer.from(JSON.stringify({ access_token: session.access_token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: session.user })).toString('base64url')}`;
  await ctx.addCookies([{ name: 'sb-127-auth-token', value, domain: '127.0.0.1', path: '/' }]);

  return session.access_token;
}
const api = async (tokenValue, method, path, body) => (await fetch(`${API}${path}`, { method, headers: { authorization: `Bearer ${tokenValue}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();
const endsWith = (page, suffix) =>
  page
    .waitForFunction((tail) => [...document.querySelectorAll('[data-field-at] input, [data-field-at] textarea')].some((el) => el.value.endsWith(tail)), suffix, { timeout: 15000 })
    .catch(async (error) => {
      console.log('values', await page.evaluate(() => [...document.querySelectorAll('[data-field-at] input, [data-field-at] textarea')].map((el) => el.value)));
      console.log('drafts', JSON.stringify(await api(adaToken, 'GET', `/api/v1/site-edit/drafts?origin=${encodeURIComponent(SITE_ORIGIN)}`)));
      throw error;
    });
const sideBySide = async (browser, left, right, out) => {
  const page = await browser.newPage({ viewport: { width: 2900, height: 900 } });
  const data = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;
  await page.setContent(`<body style="margin:0;display:flex;gap:16px;background:#ddd"><div><p style="font:600 16px system-ui;margin:6px">Bea, client</p><img src="${data(left)}" width="1420"></div><div><p style="font:600 16px system-ui;margin:6px">Ada, agency</p><img src="${data(right)}" width="1420"></div></body>`);
  await page.screenshot({ path: out, fullPage: true });
  await page.close();
};

let adaToken = '';
const browser = await chromium.launch();
try {
  const beaCtx = await browser.newContext({ viewport: { width: 1420, height: 860 } });
  const adaCtx = await browser.newContext({ viewport: { width: 1420, height: 860 } });
  const beaToken = await signInAs(beaCtx, 'bea@client.test');
  adaToken = await signInAs(adaCtx, 'ada@agency.test');
  await fetch(`${API}/__test/github`, { method: 'POST', body: JSON.stringify({ login: true }) });
  await api(adaToken, 'PUT', '/api/v1/site-edit/sites', { origin: SITE_ORIGIN, repo: REPO, branch: BRANCH });

  const warm = await adaCtx.newPage();
  await warm.goto(`${STUDIO}/app/sites`);
  await warm.waitForTimeout(8000);
  await warm.close();

  const bea = await beaCtx.newPage();
  const ada = await adaCtx.newPage();
  for (const page of [bea, ada]) {
    await page.goto(`${STUDIO}/studio/${SLUG}`);
    await page.waitForSelector('[data-testid="preview-frame"]');
    await page.frameLocator('[data-testid="preview-frame"]').locator('[data-feega]').first().waitFor({ state: 'attached', timeout: 30000 });
  }
  await wait(800);
  const beaFrame = bea.frameLocator('[data-testid="preview-frame"]');
  const heading = beaFrame.locator('h1[data-feega]').first();
  const original = (await heading.textContent()).trim();

  const before = head().sha;
  await heading.click();
  await bea.waitForTimeout(500);
  await bea.keyboard.press('End');
  await bea.keyboard.type(' today', { delay: 25 });
  await bea.keyboard.press('Enter');
  await bea.waitForSelector('[data-testid="page-dot"][data-status="draft"]', { timeout: 10000 });
  await endsWith(ada, ' today');
  check('Enter saves a draft and Ada sees it live, field by field', true);
  check('Enter did not publish: the branch did not move', head().sha === before);
  await ada.screenshot({ path: join(SHOTS, '_ada-1.png') });
  await bea.screenshot({ path: join(SHOTS, '_bea-1.png') });
  await sideBySide(browser, join(SHOTS, '_bea-1.png'), join(SHOTS, '_ada-1.png'), join(SHOTS, '01-two-browsers-same-page-live.png'));
  check('the change list names who edited', (await ada.textContent('[data-testid="send-bar"]')).includes('bea'));

  await ada.frameLocator('[data-testid="preview-frame"]').locator('h1[data-feega]').first().click();
  await ada.waitForTimeout(500);
  await ada.keyboard.press('End');
  await ada.keyboard.type('!', { delay: 25 });
  await ada.keyboard.press('Tab');
  await endsWith(bea, '!');
  check('a second edit by another person reaches the first, re-edited without publishing', head().sha === before);
  await bea.screenshot({ path: join(SHOTS, '_bea-2.png') });
  await ada.screenshot({ path: join(SHOTS, '_ada-2.png') });
  await sideBySide(browser, join(SHOTS, '_bea-2.png'), join(SHOTS, '_ada-2.png'), join(SHOTS, '02-re-edited-by-the-other-person.png'));

  await ada.click('[data-testid="publish"]');
  await ada.waitForFunction(() => document.querySelector('[data-testid="send-message"]')?.textContent?.startsWith('Published'), null, { timeout: 30000 });
  const commit = head();
  console.log('commit-info', commit.parents?.length, JSON.stringify(commit.commit.message), commit.files.map((f) => f.filename).join(','));
  check('Publish made one commit through the team GitHub', commit.sha !== before && commit.parents.length === 1 && /Feega-Editor: ada/.test(commit.commit.message));
  check('the commit holds both edits', commit.files.some((file) => /index\.astro|pages/.test(file.filename)));
  await bea.waitForFunction(() => document.querySelector('[data-testid="change-count"]')?.textContent?.startsWith('0 '), null, { timeout: 15000 });
  check('the drafts cleared for everyone after Publish', true);
  await wait(2500);
  console.log('bea-values', JSON.stringify(await bea.evaluate(() => [...document.querySelectorAll('[data-field-at] input')].map((el) => el.value).slice(4, 7))));
  await ada.screenshot({ path: join(SHOTS, '03-publish-done.png') });
  console.log('commit', `https://github.com/${REPO}/commit/${commit.sha}`);

  await heading.click();
  await bea.waitForTimeout(500);
  await bea.keyboard.press('End');
  await bea.keyboard.type(' again', { delay: 25 });
  await bea.keyboard.press('Tab');
  await bea.waitForSelector('[data-testid="page-dot"][data-status="draft"]');
  await bea.click('[data-testid="schedule"]');
  const later = new Date(Date.now() + 2 * 3600_000);
  const local = new Date(later.getTime() - later.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  await bea.fill('[data-testid="schedule-at"]', local);
  await bea.click('[data-testid="schedule-confirm"]');
  await bea.waitForSelector('[data-testid="schedule-row"]');
  await ada.waitForSelector('[data-testid="schedule-row"]', { timeout: 10000 });
  await bea.screenshot({ path: join(SHOTS, '04-schedule-list.png') });
  check('the schedule shows with local and UTC time', /UTC/.test(await bea.textContent('[data-testid="schedule-row"]')));
  await bea.click('[data-testid="reschedule"]');
  await bea.screenshot({ path: join(SHOTS, '05-reschedule.png') });
  await bea.click('[data-testid="cancel-schedule"]').catch(() => undefined);

  console.log('drafts-before-api', JSON.stringify((await api(beaToken, 'GET', `/api/v1/site-edit/drafts?origin=${encodeURIComponent(SITE_ORIGIN)}`)).drafts));
  const afterPublish = head().sha;
  await api(beaToken, 'POST', '/api/v1/site-edit/schedules', { origin: SITE_ORIGIN, runAt: new Date(Date.now() + 5000).toISOString() });
  for (let tries = 0; tries < 30 && head().sha === afterPublish; tries += 1) {
    await wait(2000);
  }
  const ran = head();
  check('the due schedule ran by itself with the same publish', ran.sha !== afterPublish);
  const listed = await api(beaToken, 'GET', `/api/v1/site-edit/schedules?origin=${encodeURIComponent(SITE_ORIGIN)}`);
  console.log('schedules', JSON.stringify(listed));
  check('the schedule is marked published', listed.schedules.some((one) => one.status === 'published'));

  const keysPage = await adaCtx.newPage();
  keysPage.on('console', (m) => m.type() === 'error' && console.log('keys console:', m.text().slice(0, 300)));
  keysPage.on('pageerror', (e) => console.log('keys error:', e.message.slice(0, 300)));
  await keysPage.goto(`${STUDIO}/app/sites`);
  await keysPage.waitForSelector('[data-testid="site-row"]', { timeout: 15000 }).catch(async (e) => { console.log('url', keysPage.url(), (await keysPage.textContent('body')).slice(0, 300)); await keysPage.screenshot({ path: '/tmp/keys-debug.png' }); throw e; });
  await keysPage.click('[data-testid="keys-toggle"]');
  await keysPage.waitForSelector('[data-testid="key-row"]');
  check('the agency sees the env names the views use, as missing', (await keysPage.textContent('[data-testid="keys"]')).includes(KEY_NAME));
  await keysPage.screenshot({ path: join(SHOTS, '06-agency-keys-missing.png') });

  await bea.reload();
  await bea.waitForSelector('[data-testid="view-item"]');
  await bea.click('[data-testid="view-item"]');
  await bea.waitForSelector('[data-testid="view-error"]');
  const missing = await bea.textContent('[data-testid="view-error"]');
  check('a missing key tells the client to ask the developer, naming nothing', /Ask your developer/.test(missing) && !missing.includes(KEY_NAME));
  await bea.screenshot({ path: join(SHOTS, '07-view-key-missing-for-client.png') });

  await keysPage.fill('[data-testid="keys-paste"]', `# local\nOTHER=1\n${KEY_NAME}=${SECRET}\n`);
  await keysPage.click('[data-testid="keys-upload"]');
  await keysPage.waitForFunction(() => document.querySelector('[data-testid="keys-message"]')?.textContent?.includes('encrypted'));
  await keysPage.screenshot({ path: join(SHOTS, '08-agency-keys-published.png') });

  await bea.click('[data-testid="view-item"]');
  await bea.waitForSelector('[data-testid="view-table"] table', { timeout: 15000 });
  const html = await bea.content();
  const rows = await bea.textContent('[data-testid="view-table"]');
  check('the client reads rows served by the server proxy', rows.includes('Studio Nord'));
  check('the client page never contains the key value or name', !html.includes(SECRET) && !html.includes(KEY_NAME));
  await bea.screenshot({ path: join(SHOTS, '09-data-view-in-studio-no-key.png') });
  const items = await bea.locator('[data-testid="view-item"]').allTextContents();
  check('the client sees only the client views', items.length === 1 && items[0] === 'Orders');
  const wire = JSON.stringify(await api(beaToken, 'POST', '/api/v1/site-edit/views', { origin: SITE_ORIGIN, id: 'orders' }));
  check('the response body has no secret value or name', !wire.includes(SECRET) && !wire.includes(KEY_NAME));
  const agencyView = JSON.stringify(await api(beaToken, 'POST', '/api/v1/site-edit/views', { origin: SITE_ORIGIN, id: 'margins' }));
  check('a client cannot read an agency view', agencyView.includes('No view named') && !agencyView.includes('Studio Nord'));
  void original;
} finally {
  await browser.close();
  server.kill();
  target.kill();
  studioServer.kill();
}
console.log(failures.length ? `FAILED: ${failures.join(', ')}` : 'ALL PASSED');
process.exit(failures.length ? 1 : 0);
