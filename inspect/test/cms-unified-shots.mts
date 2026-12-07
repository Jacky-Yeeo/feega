import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { startPostgres } from '../src/host/data/local-postgres.ts';
import { AccountState, ToView, VisitorKind } from '../src/messages.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const WIDTH = Number(process.env.WIDTH ?? 1440);
const HEIGHT = 900;
const SUFFIX = `${process.env.LIGHT ? 'light' : 'dark'}-${WIDTH}`;
const LANDING = fileURLToPath(new URL('./fixtures/data-landing', import.meta.url));
const ASSETS = fileURLToPath(new URL('./fixtures/cms-site/assets', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2200;
mkdirSync(SHOTS, { recursive: true });

const db = startPostgres();
const client = new pg.Client({ connectionString: db.url });
await client.connect();
await client.query(readFileSync(join(LANDING, 'seed.sql'), 'utf8'));
const sql = async (text: string) => (await client.query(text)).rows[0];

function project(withViews: boolean) {
  const root = mkdtempSync(join(tmpdir(), 'cms-unified-'));
  cpSync(LANDING, root, { recursive: true });
  cpSync(ASSETS, join(root, 'assets'), { recursive: true });
  const index = join(root, 'index.html');
  const home = readFileSync(index, 'utf8')
    .replace('<p class="count" id="count">&nbsp;</p>', '<p class="count" id="count">&nbsp;</p>\n        <img class="shot" src="/assets/hero.svg" alt="A launch plan on a shared board" width="520" />\n        <p class="stamp">Updated {lastUpdated}</p>')
    .replace('<a href="#join">Join</a>', '<a href="#join">Join</a><a href="/about.html">About</a><a href="/contact.html">Contact</a>');
  writeFileSync(index, home);
  const other = (title: string) => home.replace('Light for the work you do at night', title);
  writeFileSync(join(root, 'about.html'), other('About our small team'));
  writeFileSync(join(root, 'contact.html'), other('Talk to us'));
  if (withViews) {
    const shared = join(root, '.feega/views/testimonials.json');
    writeFileSync(shared, JSON.stringify({ ...JSON.parse(readFileSync(shared, 'utf8')), audience: 'client' }, null, 2));
  } else {
    rmSync(join(root, '.feega'), { recursive: true });
  }
  symlinkSync(MODULES, join(root, 'node_modules'));
  writeFileSync(join(root, '.env'), `DATABASE_URL=${db.url}\n`);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=A', '-c', 'user.email=a@b.c', 'add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=A', '-c', 'user.email=a@b.c', 'commit', '-q', '-m', 'Site'], { cwd: root });

  return root;
}

const root = project(true);
process.env.DATA_FENCE = root;
const html = () => readFileSync(join(root, 'index.html'), 'utf8');
const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page, frame } = panel;
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
await page.waitForTimeout(1500);
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
};

await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=collections-bar]').waitFor();
await page.locator('[data-testid=page-form] input.input').first().waitFor({ timeout: 30000 });
await settle(1500);

assert.equal(await page.locator('form.address').count(), 0, 'no address bar in CMS');
assert.equal(await page.locator('[data-testid=tb-center] *, .tb-center > *').count(), 0, 'no top bar controls in CMS');
assert.equal(await page.locator('[data-testid=editor-modes] button').count(), 2, 'Design and CMS');
const titles = await page.locator('[data-testid=collection-page] .title').allTextContents();
assert.ok(['Home', 'About', 'Contact'].every((t) => titles.includes(t)), `human page titles, got ${titles}`);
assert.ok((await page.locator('[data-testid=data-list-item]').count()) >= 4, 'data collections listed');
assert.ok((await page.locator('[data-testid=page-form] [data-field-at]').count()) >= 6, 'the form lists the page entries');
await page.locator('[data-testid=page-form] .pf-field.locked').first().waitFor({ timeout: 30000 });
await settle(500);
await shot('1-collections-and-page-form');

const title = page.locator('[data-testid=page-form] .pf-field', { hasText: 'Title' }).locator('input').first();
await title.fill('Light for the work you love');
await title.press('Enter');
await settle();
assert.match(html(), /Light for the work you love/, 'form edit reached the source');
assert.equal(await frame.locator('h1').textContent(), 'Light for the work you love', 'the preview shows the form edit');

const box = (await frame.locator('h1').boundingBox())!;
await page.mouse.click(box.x + box.width - 8, box.y + box.height / 2);
await settle(800);
await frame.locator('h1').evaluate((el) => {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const selection = getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
});
await page.keyboard.type(' at night');
await page.keyboard.press('Escape');
await settle();
assert.match(html(), /Light for the work you love at night/, 'inline edit in the preview reached the source');
assert.equal(await title.inputValue(), 'Light for the work you love at night', 'the form follows the preview');
await shot('2-edit-in-preview');

await page.locator('[data-testid=bar-toggle]').click();
assert.equal(await page.locator('[data-testid=app-frame]').isVisible(), false, 'preview toggles off');
await shot('3-preview-off');
await page.locator('[data-testid=left-toggle]').click();
await settle(400);
await shot('3b-both-bars-closed');
await page.locator('[data-testid=left-toggle]').click();
await page.locator('[data-testid=bar-toggle]').click();

await page.locator('[data-testid=data-list-item]', { hasText: 'Waitlist signups' }).click();
await page.locator('[data-testid=data-view] h2', { hasText: 'Waitlist signups' }).waitFor();
await settle(600);
assert.equal(await page.locator('[data-testid=app-frame]').isVisible(), false, 'no preview for a data view');
assert.equal(await page.locator('[data-testid=bar-toggle]').isDisabled(), true, 'preview toggle disabled for a data view');
await shot('4-data-view-waitlist');

await page.locator('[data-testid=data-row]').nth(1).click();
await page.locator('[data-testid=data-sheet]').waitFor();
const nameBefore = await page.locator('[data-testid=data-sheet] #row-name').inputValue();
await page.keyboard.press('Escape');
assert.equal(await page.locator('[data-testid=data-sheet]').count(), 0, 'Esc closes the sheet');
await page.locator('[data-testid=data-row]').nth(1).click();
await page.locator('[data-testid=data-sheet]').waitFor();
await page.locator('[data-testid=data-sheet-next]').click();
assert.notEqual(await page.locator('[data-testid=data-sheet] #row-name').inputValue(), nameBefore, 'next row');
await page.locator('[data-testid=data-sheet] #row-name').fill('Ada Lovelace');
await page.locator('[data-testid=data-sheet] #row-name').press('Tab');
await shot('5-row-sheet');
await page.locator('[data-testid=data-save]').click();
await page.locator('[data-testid=data-confirm]').waitFor();
await shot('6-confirm');
await page.locator('[data-testid=data-confirm-yes]').click();
await settle(900);
assert.equal((await sql("select count(*)::int as n from waitlist where name = 'Ada Lovelace'")).n, 1, 'sheet write reached the database');

await page.locator('[data-testid=data-list-item]', { hasText: 'Testimonials' }).click();
await page.locator('[data-testid=data-card]').first().waitFor();
await page.locator('[data-testid=data-card]').nth(2).click();
await page.locator('[data-testid=data-sheet]').waitFor();
await shot('7-testimonials-sheet');
await page.keyboard.press('Escape');

await page.locator('[data-testid=changes-toggle]').click();
await page.locator('[data-testid=cms-changes]').waitFor();
const written = await page.locator('[data-testid=change-written]').count();
assert.ok(written >= 1, 'data writes are listed as done');
assert.ok((await page.locator('[data-testid=change-entry]').count()) > written, 'page edits are listed with the data writes');
await shot('8-changes');
await page.locator('[data-testid=changes-toggle]').click();

panel.asClient();
await panel.reply({ kind: ToView.Account, state: AccountState.SignedIn, email: 'cleo@client.example', visitor: { role: 'client', kind: VisitorKind.Member, url: 'https://share.example' } });
await panel.reply({ kind: ToView.FilesChanged, files: ['.feega/views/waitlist.json'] });
await settle(1200);
assert.equal(await page.locator('[data-testid=editor-modes]').count(), 0, 'a client has no mode switch');
await page.locator('[data-testid=collections-bar]').waitFor();
await settle(800);
const views = await page.locator('[data-testid=data-list-item] .title').allTextContents();
assert.deepEqual(views, ['Testimonials'], 'a client sees only the views opened to clients');
assert.equal(await page.locator('[data-action=finish]').textContent().then((t) => t?.trim()), 'Send for review');
await shot('9-client-role');
await panel.close();
rmSync(root, { recursive: true, force: true });

const bare = project(false);
process.env.DATA_FENCE = bare;
const empty = await openPanel(bare, process.env.LIGHT ? LIGHT : DARK);
await empty.page.setViewportSize({ width: WIDTH, height: HEIGHT });
await empty.page.waitForTimeout(1500);
await empty.page.locator('[data-mode=cms]').click();
await empty.page.locator('[data-testid=data-none]').waitFor();
await empty.page.waitForTimeout(1500);
await empty.page.screenshot({ path: join(SHOTS, `10-empty-state-${SUFFIX}.png`) });
await empty.close();

await client.end();
db.stop();
console.log('done');
process.exit(0);
