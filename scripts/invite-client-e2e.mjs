import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API = process.env.INVITE_E2E_API;
const DB = process.env.INVITE_E2E_DB;
const ANON = process.env.INVITE_E2E_ANON;
const SERVICE = process.env.INVITE_E2E_SERVICE;
const LOCAL = /^(127\.0\.0\.1|localhost)$/;
if (!API || !DB || !ANON || !SERVICE || !LOCAL.test(new URL(API).hostname) || !LOCAL.test(new URL(DB).hostname)) {
  throw new Error('Set INVITE_E2E_API, INVITE_E2E_DB, INVITE_E2E_ANON and INVITE_E2E_SERVICE to a LOCAL Supabase. Remote databases are refused.');
}

const APP_PORT = 5291;
const SITE_PORT = 5292;
const EDITOR_PORT = 5293;
const APP = `http://127.0.0.1:${APP_PORT}`;
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const EDITOR = `http://127.0.0.1:${EDITOR_PORT}`;
const SHOTS = join(homedir(), 'Documents/feega-media/invite-client');
const SANDBOX = 'https://github.com/andreabuttarelli/feega-ext-sandbox';
const PASSWORD = 'password-123';
const ORG = '11111111-1111-4111-8111-111111111111';
const HOSTILE_ENV = { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (name, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) failures.push(name);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const children = [];
const spawned = (command, args, options) => {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  children.push(child);
  return child;
};
async function until(label, probe, timeout = 120000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await probe().catch(() => false)) return;
    await wait(500);
  }
  throw new Error(`timed out: ${label}`);
}

const db = new pg.Client({ connectionString: DB });
await db.connect();
await db.query('truncate public.orgs cascade');
await db.query('delete from auth.users');

async function userOf(email) {
  const made = await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }) });
  const user = await made.json();
  const grant = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) })).json();
  await db.query(`insert into public.profiles (id, email, name, first_name, last_name, active_org_id, onboarding_status) values ($1, $2, $3, $3, $3, null, 'completed')`, [user.id, email, email.split('@')[0]]);
  return { id: user.id, grant };
}

const ada = await userOf('ada@agency.test');
const dev = await userOf('dev@agency.test');
await db.query("insert into public.orgs (id, name, slug) values ($1, 'Agency', 'agency')", [ORG]);
await db.query("insert into public.orgs_members (org_id, user_id, role) values ($1, $2, 'admin'), ($1, $3, 'developer')", [ORG, ada.id, dev.id]);
await db.query('update public.profiles set active_org_id = $1', [ORG]);

const fakeResend = join(mkdtempSync(join(tmpdir(), 'feega-resend-')), 'fake-resend.mjs');
const MAIL_LOG = join(tmpdir(), `feega-mail-${process.pid}.jsonl`);
writeFileSync(MAIL_LOG, '');
writeFileSync(fakeResend, `import { appendFileSync } from 'node:fs';
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.resend.com')) {
    appendFileSync(${JSON.stringify(MAIL_LOG)}, JSON.stringify(JSON.parse(init.body)) + '\\n');
    return new Response(JSON.stringify({ id: 'fake' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return real(url, init);
};
`);

const app = spawned('npx', ['vite', 'dev', '--port', String(APP_PORT), '--host', '127.0.0.1'], {
  cwd: ROOT,
  env: { ...process.env, ...HOSTILE_ENV, PUBLIC_SUPABASE_URL: API, PUBLIC_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, PUBLIC_APP_URL: APP, FEEGA_STUDIO_ALLOW_PRIVATE_SITES: '1', RESEND_API_KEY: 'local-fake', NODE_OPTIONS: `--import ${fakeResend}` },
  stdio: 'ignore'
});
await until('app', async () => (await fetch(`${APP}/login`)).status < 500);

const work = mkdtempSync(join(tmpdir(), 'feega-invite-e2e-'));
const project = join(work, 'sandbox');
execFileSync('git', ['clone', '--depth', '1', SANDBOX, project], { stdio: 'ignore' });
mkdirSync(join(project, '.feega/views'), { recursive: true });
writeFileSync(join(project, '.feega/views/orders.json'), JSON.stringify({ title: 'Orders', source: { kind: 'http', url: 'https://api.example.com/orders', headers: { authorization: 'Bearer ${ORDERS_TOKEN}' } }, show: { shape: 'table' } }));
writeFileSync(join(project, '.env'), 'ORDERS_TOKEN=local-secret-value\nUNRELATED=1\n');
const manifest = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'));
writeFileSync(join(project, 'package.json'), JSON.stringify({ ...manifest, homepage: SITE }, null, 2));
const gitOf = (...args) => execFileSync('git', args, { cwd: project }).toString().trim();

const live = { snippet: false, csp: '' };
const site = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html', ...(live.csp && { 'content-security-policy': live.csp }) });
  res.end(`<html><body><h1>Client site</h1>${live.snippet ? `<script src="${APP}/feega-site.js" defer></script>` : ''}</body></html>`);
});
await new Promise((resolve) => site.listen(SITE_PORT, '127.0.0.1', resolve));

const home = mkdtempSync(join(tmpdir(), 'feega-home-'));
const session = (one) => ({ access_token: one.grant.access_token, refresh_token: one.grant.refresh_token, expires_at: one.grant.expires_at, user: { id: one.id, email: one.grant.user.email } });
mkdirSync(join(home, '.config/feega'), { recursive: true });
writeFileSync(join(home, '.config/feega/session.json'), JSON.stringify(session(ada)));
const editor = spawned('node', [join(ROOT, 'npx/dist/cli.cjs'), project, '--port', String(EDITOR_PORT), '--no-open', '--yes'], { env: { ...process.env, ...HOSTILE_ENV, HOME: home, FEEGA_WEB_URL: APP }, stdio: 'ignore' });
await until('editor', async () => (await fetch(EDITOR)).ok);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
try {
  await page.goto(EDITOR);
  await page.waitForSelector('[data-testid="cms-mode"]', { timeout: 60000 });
  const onboarding = page.locator('[data-testid="onboarding-close"]');
  await onboarding.waitFor({ timeout: 5000 }).then(() => onboarding.click(), () => undefined);
  await page.click('[data-testid="cms-mode"]');
  await page.waitForSelector('[data-testid="invite-client"]');
  await page.screenshot({ path: join(SHOTS, '1-cms-button.png') });

  await page.click('[data-testid="invite-client"]');
  await page.waitForSelector('[data-testid="invite-form"]', { timeout: 30000 });
  check('the form does not ask for the site: it was detected from package.json', (await page.locator('[data-testid="invite-site"]').count()) === 0);
  check('the keys checkbox names the key and the copy', (await page.textContent('[data-testid="invite-keys"] + span')).includes('ORDERS_TOKEN') && (await page.textContent('[data-testid="invite-keys"] + span')).includes('Your client will never see them'));
  await page.fill('[data-testid="invite-email"]', 'bea@client.test');
  await page.check('[data-testid="invite-keys"]');
  await page.screenshot({ path: join(SHOTS, '2-form.png') });
  await page.click('[data-testid="invite-submit"]');

  await db.query('insert into public.org_github_connections (org_id, github_user_id, login, sealed_grant) values ($1, 1, $2, $3)', [ORG, 'agency-bot', 'sealed']);
  await page.waitForSelector('[data-testid="invite-open-studio"], [data-step="invite"][data-result="failed"]', { timeout: 90000 });
  await page.screenshot({ path: join(SHOTS, '3-progress.png') });

  const results = await page.$$eval('[data-testid="invite-steps"] li[data-step]', (items) => Object.fromEntries(items.map((item) => [item.dataset.step, item.dataset.result])));
  console.log(results);
  check('every step ended well', Object.values(results).every((result) => result === 'done'));
  check('Open in Studio is offered', await page.locator('[data-testid="invite-open-studio"]').isVisible());

  const layout = readFileSync(join(project, 'src/layouts/BaseLayout.astro'), 'utf8');
  check('the snippet is in the layout', layout.includes(`${APP}/feega-site.js`));
  check('the header is in public/_headers', existsSync(join(project, 'public/_headers')) && readFileSync(join(project, 'public/_headers'), 'utf8').includes(`frame-ancestors ${APP}`));
  check('the developer sees the edits in git status', gitOf('status', '--porcelain').includes('public/_headers'));

  const sites = (await db.query('select origin, repo, branch from public.org_sites')).rows;
  check('the site is registered with repo and branch', sites.length === 1 && sites[0].origin === SITE && sites[0].repo === 'andreabuttarelli/feega-ext-sandbox' && sites[0].branch === 'main');
  const invites = (await db.query('select email, role from public.orgs_invites where email = $1', ['bea@client.test'])).rows;
  check('the invite has the content editor role', invites.length === 1 && invites[0].role === 'content_editor');
  const mails = readFileSync(MAIL_LOG, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  check('the invite email went out through the mail boundary', mails.some((mail) => mail.to.includes('bea@client.test')));
  const stored = (await db.query("select name from public.cloud_project_env where name = 'ORDERS_TOKEN'")).rows;
  check('the view key is in the vault', stored.length === 1);
  const leaked = (await db.query("select count(*)::int as n from public.cloud_project_env where to_jsonb(cloud_project_env)::text like '%local-secret-value%'")).rows[0].n;
  const sealed = (await db.query("select count(*)::int as n from vault.secrets where secret like '%local-secret-value%'")).rows[0].n;
  check('the secret value is in no readable table and is encrypted in the vault', leaked === 0 && sealed === 0);

  const adaPage = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const cookie = `base64-${Buffer.from(JSON.stringify({ access_token: ada.grant.access_token, refresh_token: ada.grant.refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: ada.grant.expires_at, user: ada.grant.user })).toString('base64url')}`;
  const CHUNK = 3000;
  const chunks = cookie.match(new RegExp(`.{1,${CHUNK}}`, 'g'));
  await adaPage.context().addCookies(chunks.map((value, index) => ({ name: `sb-127-auth-token.${index}`, value, domain: '127.0.0.1', path: '/' })));
  await adaPage.goto(`${APP}/app/sites`);
  await adaPage.waitForSelector('[data-testid="site-row"]', { timeout: 20000 }).catch(async (error) => {
    await adaPage.screenshot({ path: join(SHOTS, 'failure-sites.png') });
    console.log(adaPage.url(), (await adaPage.textContent('body')).slice(0, 300));
    throw error;
  });
  await adaPage.waitForSelector('[data-testid="site-status"][data-state="waiting"]', { timeout: 30000 });
  check('the Sites page waits for the snippet', true);
  await adaPage.screenshot({ path: join(SHOTS, '4-sites-waiting.png') });

  live.snippet = true;
  live.csp = readFileSync(join(project, 'public/_headers'), 'utf8').match(/frame-ancestors [^\n]+/)[0];
  await adaPage.click('[data-testid="recheck"]');
  await adaPage.waitForSelector('[data-testid="site-status"][data-state="ready"]', { timeout: 30000 });
  check('after the deploy the Sites page says Ready', true);
  check('the Sites page counts the invited person', (await adaPage.textContent('[data-testid="site-people"]')).trim() === '1');
  await adaPage.screenshot({ path: join(SHOTS, '5-sites-ready.png') });
} catch (error) {
  console.error(error);
  failures.push(String(error));
  await page.screenshot({ path: join(SHOTS, 'failure.png') }).catch(() => undefined);
} finally {
  await browser.close();
  children.forEach((child) => child.kill());
  site.close();
  await db.end();
}
if (failures.length) {
  console.log('FAILED', failures);
  process.exit(1);
}
console.log('all passed');
process.exit(0);
