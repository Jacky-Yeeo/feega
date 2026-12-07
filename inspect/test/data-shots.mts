import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { startPostgres } from '../src/host/data/local-postgres.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const FIXTURE = fileURLToPath(new URL('./fixtures/data-landing', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const WIDTH = 1440;
const HEIGHT = 900;
mkdirSync(SHOTS, { recursive: true });

const db = startPostgres();
const client = new pg.Client({ connectionString: db.url });
await client.connect();
await client.query(readFileSync(join(FIXTURE, 'seed.sql'), 'utf8'));

const root = mkdtempSync(join(tmpdir(), 'data-landing-'));
cpSync(FIXTURE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.env'), `DATABASE_URL=${db.url}\n`);
execFileSync('git', ['init', '-q'], { cwd: root });

process.env.DATA_FENCE = root;
const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page, frame } = panel;
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
await page.waitForTimeout(1500);

const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const pick = async (title: string) => {
  await page.locator('[data-testid=data-mode]').click();
  await page.locator('[data-testid=data-view-item]', { hasText: title }).click();
  await page.locator('[data-testid=data-view]').waitFor();
  await page.waitForTimeout(500);
};

await page.locator('[data-testid=data-mode]').click();
await page.locator('[data-testid=data-view-item]').first().waitFor();
await shot('01-data-menu');
await page.keyboard.press('Escape');

await pick('Waitlist signups');
assert.equal(await page.locator('[data-testid=data-row]').count(), 48);
await page.locator('[data-testid=data-sort]', { hasText: 'created at' }).click();
await shot('02-waitlist-table');
await page.locator('[data-testid=data-search]').fill('producthunt');
await shot('03-waitlist-search');

await pick('Waitlist size');
assert.match((await page.locator('[data-testid=data-number] .value').textContent()) ?? '', /48/);
await shot('04-waitlist-kpi');

await pick('Testimonials');
await page.locator('[data-testid=data-card]').first().waitFor();
await shot('05-testimonials-cards');
await page.locator('[data-testid=data-card]').nth(2).click();
await page.waitForTimeout(600);
await shot('05b-testimonial-highlight');
await page.locator('[data-testid=data-toggle]').nth(2).click();
await page.locator('[data-testid=data-confirm]').waitFor();
await shot('06-testimonials-confirm');
await page.locator('[data-testid=data-cancel]').click();
assert.equal((await client.query('select published from testimonials where id = 3')).rows[0].published, false, 'cancel writes nothing');
await page.locator('[data-testid=data-toggle]').nth(2).click();
await page.locator('[data-testid=data-confirm-yes]').click();
await page.waitForTimeout(800);
assert.equal((await client.query('select published from testimonials where id = 3')).rows[0].published, true, 'confirmed write reached the database');
await shot('07-testimonials-after-write');

await pick('Visits per day');
await page.locator('[data-testid=data-chart]').waitFor();
await page.locator('[data-testid=data-chart] .bar').nth(5).hover();
await shot('08-visits-chart');

await pick('Orders (missing env)');
await page.locator('[data-testid=data-error]').waitFor();
assert.match((await page.locator('[data-testid=data-error]').textContent()) ?? '', /Missing env var ORDERS_DATABASE_URL/);
await shot('09-error-missing-env');

await pick('Cleanup (not a SELECT)');
await page.locator('[data-testid=data-error]').waitFor();
assert.match((await page.locator('[data-testid=data-error]').textContent()) ?? '', /Only SELECT/);
assert.equal((await client.query("select count(*)::int as n from waitlist where source = 'twitter'")).rows[0].n, 12, 'nothing deleted');
await shot('10-error-non-select');

await client.end();
db.stop();
await panel.close();
process.exit(0);
