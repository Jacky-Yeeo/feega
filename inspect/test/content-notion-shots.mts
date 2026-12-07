import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = process.env.INSPECT_APP_ROOT ?? fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const COPIED = ['index.html', 'style.css', 'feega.content.json', 'assets', 'package.json', 'vite.config.js'];
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'notion-shots-'));
  COPIED.forEach((name) => cpSync(join(SOURCE, name), join(root, name), { recursive: true }));
  symlinkSync(MODULES, join(root, 'node_modules'));
  const index = join(root, 'index.html');
  writeFileSync(index, readFileSync(index, 'utf8').replace('<p>Northwind Labs, Via Roma 1, Milano</p>', '<p>Northwind Labs, Via Roma 1, Milano</p>\n      <p class="stamp">Updated {lastUpdated}</p>'));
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
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);

async function boxOf(selector: string) {
  await frame.locator(selector).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  return (await frame.locator(selector).first().boundingBox())!;
}

async function hover(selector: string) {
  const box = await boxOf(selector);
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.waitForTimeout(600);
  await page.mouse.move(box.x + 12, box.y + box.height / 2);
  await page.waitForTimeout(500);
  return box;
}

await page.locator('[data-mode=content]').click();
await page.locator('[data-testid=content-editor]').waitFor();
await page.locator('[data-testid=content-outline]').waitFor();
await settle(1200);
await shot('6-minimal-right-bar');
assert.ok((await page.locator('[data-testid=content-outline] [data-outline]').count()) >= 8, 'the outline lists the content blocks');
assert.equal(await page.locator('[data-testid=content-panel]').count(), 0, 'no field form in the agency Content mode');

const title = await boxOf('h1');
await page.mouse.click(title.x + title.width - 8, title.y + title.height / 2);
await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 8000 });
await page.keyboard.press('ControlOrMeta+a');
await page.keyboard.type('Plan your launch in an afternoon, today');
await shot('1-typing-in-heading');
await page.keyboard.press('Escape');
await settle();
assert.match(html(), /<h1>Plan your launch in an afternoon, today<\/h1>/);

const lead = await hover('.lead');
await page.locator('[data-testid=add-handle]').waitFor({ timeout: 4000 });
await page.locator('[data-testid=add-handle]').click();
await page.locator('[data-testid=block-menu]').waitFor();
await page.screenshot({ path: join(SHOTS, '2-plus-handle-and-block-menu.png') });
await page.locator('[data-block=text]').click();
await settle();
await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 10000 });
assert.match(html(), /class="lead">Briefs[^\n]*<\/p>\n\s*<p class="lead">Text<\/p>/, 'the new paragraph clones the lead paragraph and sits right under it');
await page.keyboard.type('Second paragraph, same style.');
await shot('3-inserted-paragraph-typing');
await page.keyboard.press('Escape');
await settle();
assert.match(html(), /<p class="lead">Second paragraph, same style\.<\/p>/);
await page.mouse.move(lead.x + lead.width + 80, lead.y - 40);

const image = await boxOf('.hero-image');
await page.mouse.click(image.x + image.width / 2, image.y + image.height / 2);
await page.locator('[data-testid=media-popover]').waitFor({ timeout: 6000 });
await page.waitForTimeout(400);
await shot('4-image-replace-popover');
await page.locator('[data-choice="/assets/team.svg"]').click();
await settle();
assert.match(html(), /class="hero-image" src="\/assets\/team\.svg"/);

const dynamic = await boxOf('.stamp');
await page.mouse.click(dynamic.x + 10, dynamic.y + dynamic.height / 2);
await page.locator('[data-testid=content-hint]').waitFor({ timeout: 6000 });
await shot('7-code-text-hint');
assert.match(html(), /Updated \{lastUpdated\}/, 'dynamic text is untouched');

await page.locator('[data-testid=status] .close').click().catch(() => undefined);
await hover('.price');
await page.locator('[data-testid=add-handle]').click();
await page.locator('[data-block=text]').click();
await settle();
await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 10000 });
await page.keyboard.press('Backspace');
await page.keyboard.type('/');
await page.locator('[data-testid=block-menu]').waitFor({ timeout: 6000 });
await shot('5-slash-menu');
await page.locator('[data-block=heading]').click();
await settle();
assert.doesNotMatch(html(), /<p>Text<\/p>/, 'the slash menu replaced the empty block');
assert.match(html(), /<h2>Heading<\/h2>/);

await page.locator('[data-testid=writing-outline]').waitFor({ timeout: 10000 });
await page.keyboard.press('Backspace');
await page.keyboard.press('Backspace');
await settle();
assert.doesNotMatch(html(), /<h2>Heading<\/h2>/, 'backspace on an empty block removes it');

await shot('8-final');
await panel.close();
rmSync(site, { recursive: true, force: true });
console.log('done');
process.exit(0);
