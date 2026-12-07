import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? process.env.SHOTS!;
const SOURCE = process.env.INSPECT_APP_ROOT ?? fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const COPIED = ['index.html', 'style.css', 'feega.content.json', 'assets', 'package.json', 'vite.config.js'];
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'cms-shots-'));
  COPIED.forEach((name) => cpSync(join(SOURCE, name), join(root, name), { recursive: true }));
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Agency');
  git('config', 'user.email', 'agency@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const site = prepared();
const git = (...args: string[]) => execFileSync('git', args, { cwd: site, encoding: 'utf8' }).trim();
const html = () => readFileSync(join(site, 'index.html'), 'utf8');

const agency = await openPanel(site, DARK);
await agency.pickAt('.brand');
await agency.page.waitForTimeout(600);
await agency.page.locator('[data-testid=client-editing]').waitFor({ timeout: 8000 });
await agency.page.locator('[data-field=content-group]').fill('Header');
await agency.page.locator('[data-field=content-label]').fill('Brand');
await agency.page.locator('[data-testid=client-editing]').scrollIntoViewIfNeeded();
await agency.page.screenshot({ path: join(SHOTS, '1-agency-make-editable.png') });
await agency.page.locator('[data-action=make-editable]').click();
await agency.page.locator('[data-testid=declared]').waitFor({ timeout: 8000 });
await agency.page.waitForTimeout(400);
await agency.page.locator('[data-testid=client-editing]').scrollIntoViewIfNeeded();
await agency.page.screenshot({ path: join(SHOTS, '2-agency-made-editable.png') });
assert.match(readFileSync(join(site, 'feega.content.json'), 'utf8'), /header\.brand/);
await agency.close();

const client = await openPanel(site, LIGHT, undefined, undefined, { content: 'client' });
const { page, frame } = client;
const fieldOf = (id: string) => page.locator(`[data-field="${id}"]`);
const pageBox = async (selector: string) => {
  const target = (await frame.locator(selector).first().boundingBox())!;
  return { x: target.x + 6, y: target.y + 6 };
};

await fieldOf('hero.title').waitFor({ timeout: 20000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: join(SHOTS, '3-client-panel.png') });
assert.equal(await page.locator('[data-testid=content-panel] [data-field]').count(), 21);

const bare = await pageBox('h2');
await page.mouse.move(bare.x, bare.y);
await page.waitForTimeout(500);
assert.equal(await page.locator('[data-testid=hover-outline]').count(), 0, 'an undeclared element does not highlight');
await page.mouse.click(bare.x, bare.y);
await page.locator('[data-testid=content-notice]').waitFor({ timeout: 4000 });
assert.equal(await page.locator('[data-testid=selected-outline]').count(), 0, 'an undeclared element is not selectable');
await page.screenshot({ path: join(SHOTS, '4-not-selectable.png') });

const title = await pageBox('h1');
await page.mouse.move(title.x, title.y);
await page.locator('[data-testid=hover-outline]').waitFor({ timeout: 4000 });
await page.mouse.click(title.x, title.y);
await page.locator('[data-testid=selected-outline]').waitFor({ timeout: 4000 });
await page.waitForTimeout(500);
assert.equal(await page.locator('[data-field="hero.title"] input').evaluate((el) => el === document.activeElement), true, 'the page click focuses the field');
await page.screenshot({ path: join(SHOTS, '5-field-highlighted.png') });

await page.locator('[data-field="hero.title"] input').fill('Ship the launch before lunch');
await page.locator('[data-field="hero.title"] input').press('Enter');
await page.locator('[data-field="hero.title"] [data-testid=saved]').waitFor({ timeout: 8000 });
assert.match(html(), /<h1>Ship the launch before lunch<\/h1>/);
assert.equal(git('branch', '--show-current'), 'feega/content-2026-12-07');

await fieldOf('pricing.team.price').locator('input').fill('€59 / month');
await fieldOf('pricing.team.price').locator('input').press('Enter');
await fieldOf('hero.cta.link').locator('input').fill('javascript:alert(1)');
await fieldOf('hero.cta.link').locator('input').press('Enter');
await fieldOf('hero.cta.link').locator('[role=alert]').waitFor({ timeout: 8000 });
assert.doesNotMatch(html(), /javascript:/);

await fieldOf('hero.image').locator('[data-action=change-picture]').click();
await fieldOf('hero.image').locator('[data-choice="/assets/team.svg"]').click();
await fieldOf('hero.image').locator('[data-testid=saved]').waitFor({ timeout: 8000 });
assert.match(html(), /src="\/assets\/team\.svg"/);

const before = html();
await page.evaluate(() => (window as unknown as { toHost: (m: unknown) => void }).toHost({ kind: 'edit', ask: { at: 'index.html:20:11', prop: 'text', value: 'hacked', was: 'x' } }));
await page.evaluate(() => (window as unknown as { toHost: (m: unknown) => void }).toHost({ kind: 'structure', op: 'delete', at: 'index.html:20:11' }));
await page.waitForTimeout(400);
assert.deepEqual(client.refusals, ['edit', 'structure'], 'the host refuses raw edits from a client');
assert.equal(html(), before);

await page.waitForTimeout(1200);
await fieldOf('pricing.team.price').scrollIntoViewIfNeeded();
await page.screenshot({ path: join(SHOTS, '6-client-edited.png') });
await page.locator('[data-testid=content-panel] .note').fill('Spring prices and a new picture');
await page.locator('[data-action=send-for-review]').click();
await page.locator('[data-testid=content-sent]').waitFor({ timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, '7-client-sent.png') });
assert.equal(git('rev-list', '--count', 'main..HEAD'), '1');
assert.equal(git('log', '-1', '--format=%an'), 'Cleo Rossi');
await client.close();

const review = await openPanel(site, DARK);
await review.pickAt('h1');
await review.page.locator('[data-testid=content-review]').waitFor({ timeout: 8000 });
await review.page.waitForTimeout(600);
await review.page.locator('[data-testid=content-review]').scrollIntoViewIfNeeded();
await review.page.screenshot({ path: join(SHOTS, '8-agency-review.png') });
await review.close();

rmSync(site, { recursive: true, force: true });
console.log('done');
process.exit(0);
