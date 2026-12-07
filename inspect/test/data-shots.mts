import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { startPostgres } from '../src/host/data/local-postgres.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const FIXTURE = fileURLToPath(new URL('./fixtures/data-landing', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const WIDTH = Number(process.env.WIDTH ?? 1440);
const HEIGHT = 900;
const SUFFIX = `${process.env.LIGHT ? 'light' : 'dark'}-${WIDTH}`;
mkdirSync(SHOTS, { recursive: true });

const db = startPostgres();
const client = new pg.Client({ connectionString: db.url });
await client.connect();
await client.query(readFileSync(join(FIXTURE, 'seed.sql'), 'utf8'));

function project(withViews: boolean) {
  const root = mkdtempSync(join(tmpdir(), 'data-landing-'));
  cpSync(FIXTURE, root, { recursive: true });
  if (!withViews) {
    rmSync(join(root, '.feega'), { recursive: true });
  }
  symlinkSync(MODULES, join(root, 'node_modules'));
  writeFileSync(join(root, '.env'), `DATABASE_URL=${db.url}\n`);
  execFileSync('git', ['init', '-q'], { cwd: root });

  return root;
}

const root = project(true);
process.env.DATA_FENCE = root;
const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
await page.waitForTimeout(1500);

const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
};
const pick = async (title: string) => {
  await page.locator('[data-testid=data-list-item]', { hasText: title }).click();
  await page.locator('[data-testid=data-view] h2', { hasText: title }).waitFor();
  await page.waitForTimeout(500);
};
const sql = async (text: string) => (await client.query(text)).rows[0];

await page.locator('[data-testid=data-mode]').click();
await page.locator('[data-testid=data-list-item]').first().waitFor();
assert.equal(await page.locator('[data-testid=toolbar] [data-testid=data-mode]').count(), 1);

await pick('Waitlist signups');
assert.equal(await page.locator('[data-testid=data-row]').count(), 48);
await shot('01-views-and-waitlist');

const first = page.locator('[data-testid=data-row]').first();
const name = first.locator('[data-testid=data-cell-input]').nth(0);
const original = await name.inputValue();
await name.fill('Ada Lovelace');
await name.press('Enter');
await page.locator('[data-testid=data-row]').nth(1).locator('[data-testid=data-cell-input]').nth(1).fill('newsletter');
await page.locator('[data-testid=data-row]').nth(1).locator('[data-testid=data-cell-input]').nth(1).press('Enter');
const seats = page.locator('[data-testid=data-row]').nth(2).locator('[data-testid=data-cell-input]').nth(2);
await seats.fill('abc');
await seats.press('Enter');
await page.locator('[data-testid=data-cell-error]').first().waitFor();
assert.ok(await page.locator('[data-testid=data-save]').isDisabled(), 'invalid number blocks save');
await shot('02-inline-editing-invalid');
await seats.fill('7');
await seats.press('Enter');
await page.locator('[data-testid=data-pending]').waitFor();
assert.match((await page.locator('[data-testid=data-pending]').textContent()) ?? '', /3 changes/);
await shot('03-pending-bar');

await page.locator('[data-testid=data-save]').click();
await page.locator('[data-testid=data-confirm]').waitFor();
await shot('04-confirm');
await page.locator('[data-testid=data-confirm-yes]').click();
await page.locator('[data-testid=data-pending]').waitFor({ state: 'detached' });
await page.waitForTimeout(600);
assert.equal((await sql("select count(*)::int as n from waitlist where name = 'Ada Lovelace'")).n, 1, 'text write reached the database');
assert.equal((await sql('select count(*)::int as n from waitlist where seats = 7')).n >= 1, true, 'number write reached the database');
void original;

await pick('Testimonials');
await page.locator('[data-testid=data-card]').first().waitFor();
await page.locator('[data-testid=data-card]').nth(2).click();
await page.locator('[data-testid=data-sheet]').waitFor();
const quote = page.locator('[data-testid=data-sheet] textarea, [data-testid=data-sheet] [data-testid=data-cell-input]').last();
await quote.fill('Pointing at the page and changing it felt like cheating. Then the change was in the repo.');
await quote.press('Tab');
await page.locator('[data-testid=data-sheet] [data-testid=data-toggle]').click();
await shot('05-testimonials-sheet');
await page.locator('[data-testid=data-save]').click();
await page.locator('[data-testid=data-confirm-yes]').click();
await page.waitForTimeout(800);
assert.equal((await sql('select published from testimonials where id = 3')).published, true, 'sheet toggle reached the database');
assert.match((await sql('select quote from testimonials where id = 3')).quote, /in the repo/);

await page.locator('[data-testid=data-show]').click();
await page.waitForTimeout(600);
assert.equal(await page.locator('[data-testid=data-screen]').count(), 0, 'Show on page leaves Data mode');
await shot('06-show-on-page');

await page.locator('[data-testid=data-mode]').click();
await pick('Visits per day');
await page.locator('[data-testid=data-chart]').waitFor();
await page.locator('[data-testid=data-chart] .bar').nth(5).hover();
await shot('07-visits-chart');

await pick('Orders (missing env)');
await page.locator('[data-testid=data-error]').waitFor();
assert.match((await page.locator('[data-testid=data-error]').textContent()) ?? '', /Missing env var ORDERS_DATABASE_URL/);
await shot('08-error-missing-env');

await pick('Cleanup (not a SELECT)');
await page.locator('[data-testid=data-error]').waitFor();
assert.match((await page.locator('[data-testid=data-error]').textContent()) ?? '', /Only SELECT/);
await shot('09-error-non-select');
await panel.close();

const bare = project(false);
process.env.DATA_FENCE = bare;
const empty = await openPanel(bare, process.env.LIGHT ? LIGHT : DARK);
await empty.page.setViewportSize({ width: WIDTH, height: HEIGHT });
await empty.page.waitForTimeout(1500);
await empty.page.locator('[data-testid=data-mode]').click();
await empty.page.locator('[data-testid=data-onboarding]').waitFor();
await empty.page.waitForTimeout(400);
await empty.page.screenshot({ path: join(SHOTS, `10-empty-state-${SUFFIX}.png`) });
await empty.close();

await client.end();
db.stop();
process.exit(0);
