import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AccountState, ToView, VisitorKind } from '../src/messages.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const WIDTH = Number(process.env.WIDTH ?? 1440);
const SUFFIX = `${WIDTH}${process.env.LIGHT ? '-light' : ''}`;
const SOURCE = fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const COPIED = ['index.html', 'style.css', 'feega.content.json', 'assets', 'package.json', 'vite.config.js'];
const SETTLE_MS = 2500;
const WIDE = 1440;
const PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#ff7a1a"/><circle cx="440" cy="150" r="90" fill="#2f6bff"/><rect x="60" y="230" width="320" height="110" rx="16" fill="#fff" opacity=".85"/></svg>';
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'simple-shots-'));
  COPIED.forEach((name) => cpSync(join(SOURCE, name), join(root, name), { recursive: true }));
  symlinkSync(MODULES, join(root, 'node_modules'));
  const index = join(root, 'index.html');
  const home = readFileSync(index, 'utf8').replace('<p>Northwind Labs, Via Roma 1, Milano</p>', '<p>Northwind Labs, Via Roma 1, Milano</p>\n      <p class="stamp">Updated {lastUpdated}</p>');
  writeFileSync(index, home.replace('<a href="#pricing">Pricing</a>', '<a href="#pricing">Pricing</a>\n        <a href="/about.html">About</a>').replace('<a href="#contact">Contact</a>', '<a href="/contact.html">Contact</a>'));
  const other = (title: string) => home.replace('Plan your launch in an afternoon', title);
  writeFileSync(join(root, 'about.html'), other('About our team'));
  writeFileSync(join(root, 'contact.html'), other('Talk to us'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Agency');
  git('config', 'user.email', 'agency@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const site = prepared();
const html = () => readFileSync(join(site, 'index.html'), 'utf8');
const panel = await openPanel(site, process.env.LIGHT ? LIGHT : DARK);
const { page, frame } = panel;
await page.setViewportSize({ width: WIDTH, height: 900 });
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);

async function boxOf(selector: string) {
  await frame.locator(selector).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  return (await frame.locator(selector).first().boundingBox())!;
}

await page.locator('[data-mode=content]').click();
await page.locator('[data-testid=content-editor]').waitFor();
await page.locator('[data-testid=content-sidebar]').waitFor();
await settle(1500);

assert.equal(await page.locator('form.address').count(), 0, 'no address bar in Content');
assert.equal(await page.locator('[data-testid=strip] [data-mode=navigate]').count(), 0, 'no Design/Navigate switch in Content');
assert.equal(await page.locator('[data-testid=ai-tab]').count(), 0, 'no tab row in Content');
await page.locator('[data-page]').nth(2).waitFor({ timeout: 15000 }).catch(() => undefined);
const titles = await page.locator('[data-page] .title').allTextContents();
assert.ok(['Home', 'About', 'Contact'].every((t) => titles.includes(t)), `pages are listed by human title, got ${titles}`);
assert.ok((await page.locator('[data-testid=content-outline] [data-outline]').count()) >= 8, 'the outline lists the page');
await shot('1-pages-and-outline');

const stampRow = page.locator('[data-outline][data-locked=true]').first();
await stampRow.waitFor({ timeout: 15000 });
assert.equal(await stampRow.getAttribute('title'), 'Set by the developer');

await page.locator('[data-page="/about.html"]').click();
await settle();
assert.match(await page.locator('[data-testid=app-frame]').getAttribute('src') ?? '', /about/);
await page.locator('[data-page="/"]').click();
await settle();

const title = await boxOf('h1');
await page.mouse.click(title.x + title.width - 8, title.y + title.height / 2);
await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 8000 });
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
await page.keyboard.type(', today');
await shot('2-editing-heading');
await page.keyboard.press('Shift+Enter');
await page.keyboard.press('Escape');
await settle();
assert.match(html(), /<h1>Plan your launch in an afternoon, today<\/h1>/, 'shift+enter adds no break');

const lead = await boxOf('.lead');
await page.mouse.click(lead.x + lead.width - 6, lead.y + lead.height - 8);
await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 8000 });
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
await page.keyboard.press('Enter');
await settle(3500);
assert.match(html(), /class="lead">Briefs[^\n]*<\/p>\n\s*<p class="lead">Text<\/p>/, 'enter at the end makes a new text of the same kind below');
await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 10000 });
await page.keyboard.type('And a second line.');
await page.keyboard.press('Escape');
await settle();

const hovered = await boxOf('.lead');
await page.mouse.move(hovered.x + 40, hovered.y + hovered.height / 2);
await page.waitForTimeout(600);
await page.mouse.move(hovered.x + 10, hovered.y + hovered.height / 2);
await page.locator('[data-testid=add-handle]').waitFor({ timeout: 5000 }).catch(async (e) => { await page.screenshot({ path: '/tmp/fail.png' }); throw e; });
await shot('3a-hover-hint');
await page.locator('[data-testid=add-handle]').click();
await page.locator('[data-testid=block-menu]').waitFor();
await shot('3-plus-menu');
await page.keyboard.press('Escape');

if (WIDTH >= WIDE) {
const hero = await boxOf('.hero-image');
await page.mouse.click(hero.x + hero.width / 2, hero.y + hero.height / 2);
await page.locator('[data-testid=media-popover]').waitFor({ timeout: 6000 });
await shot('4-image-popover');
writeFileSync(join(tmpdir(), 'team-photo.svg'), PHOTO);
await page.locator('[data-testid=media-file]').setInputFiles(join(tmpdir(), 'team-photo.svg'));
await settle(3500);
assert.match(html(), /class="hero-image" src="\/images\/team-photo\.svg"/);
assert.ok(existsSync(join(site, 'public/images/team-photo.svg')), 'the file is in the public folder');

const again = await boxOf('.hero-image');
const dt = await page.evaluateHandle((svg) => {
  const transfer = new DataTransfer();
  transfer.items.add(new File([svg.replace('#ff7a1a', '#2f6bff')], 'dropped.svg', { type: 'image/svg+xml' }));
  return transfer;
}, PHOTO);
const where = { clientX: again.x + again.width / 2, clientY: again.y + again.height / 2, dataTransfer: dt };
await page.dispatchEvent('[data-testid=content-editor]', 'dragover', where);
await page.locator('[data-testid=drop-outline]').waitFor({ timeout: 5000 });
await shot('5-image-drop');
await page.dispatchEvent('[data-testid=content-editor]', 'drop', where);
await settle(3500);
assert.match(html(), /class="hero-image" src="\/images\/dropped\.svg"/);

const big = await page.evaluateHandle(() => {
  const transfer = new DataTransfer();
  transfer.items.add(new File([new Uint8Array(6 * 1024 * 1024)], 'huge.png', { type: 'image/png' }));
  return transfer;
});
await page.dispatchEvent('[data-testid=content-editor]', 'drop', { ...where, dataTransfer: big });
await page.locator('.toast', { hasText: 'larger than 5 MB' }).waitFor({ timeout: 5000 });
assert.doesNotMatch(html(), /huge/);

}

const entries = await page.locator('[data-testid=change-entry] p').allTextContents();
assert.ok(entries.some((e) => e === 'Changed heading on Home'), `humanized changes, got ${entries}`);
assert.ok(entries.every((e) => !/\.html|:\d/.test(e)), 'no file names in the changes');
await shot('6-changes-list');
const before = entries.length;
await page.locator('[data-testid=change-entry] .undo').first().click();
await settle();
assert.equal(await page.locator('[data-testid=change-entry]').count(), before - 1, 'undo removes the change');

const stamp = await boxOf('.stamp');
await page.mouse.click(stamp.x + 10, stamp.y + stamp.height / 2);
await page.locator('[data-testid=content-hint]').waitFor({ timeout: 6000 });
assert.equal(await page.locator('[data-testid=content-hint]').textContent().then((t) => t?.trim()), 'Set by the developer');
await shot('7-locked-text');
assert.match(html(), /Updated \{lastUpdated\}/);

await panel.reply({ kind: ToView.Account, state: AccountState.SignedIn, email: 'cleo@client.example', visitor: { role: 'client', kind: VisitorKind.Member, url: 'https://share.example' } });
await settle(800);
assert.equal(await page.locator('[data-testid=editor-modes]').count(), 0, 'a client has no mode switch');
assert.equal(await page.locator('[data-action=ask-agent]').count(), 0, 'a client has no agent');
assert.equal(await page.locator('[data-action=finish]').textContent().then((t) => t?.trim()), 'Send for review');
await shot('8-client-role');

await panel.close();
rmSync(site, { recursive: true, force: true });
console.log('done');
process.exit(0);
