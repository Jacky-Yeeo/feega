import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = process.env.INSPECT_APP_ROOT ?? fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const COPIED = ['index.html', 'style.css', 'feega.content.json', 'assets', 'package.json', 'vite.config.js'];
const WIDTHS = [1440, 1280, 1024];
const HEIGHT = 900;
const BAR_HEIGHT = 56;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'modes-shots-'));
  COPIED.forEach((name) => cpSync(join(SOURCE, name), join(root, name), { recursive: true }));
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Agency');
  git('config', 'user.email', 'agency@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const panel = await openPanel(prepared(), process.env.LIGHT ? LIGHT : DARK);
const { page, frame } = panel;
const modes = page.locator('[data-testid=editor-modes]');

async function barShot(name: string, width: number) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(SHOTS, `${name}-${width}.png`), clip: { x: 0, y: 0, width, height: BAR_HEIGHT } });
}

async function aligned(width: number) {
  const row = await page.locator('[data-testid=toolbar]').boundingBox();
  const centre = row!.y + row!.height / 2;
  for (const selector of ['[data-testid=editor-modes]', '[data-testid=feega-menu]', '[data-testid=left-toggle]', '.address', '[data-testid=bar-toggle]']) {
    const box = await page.locator(selector).first().boundingBox();
    assert.ok(box, `${selector} at ${width}`);
    assert.ok(Math.abs(box.y + box.height / 2 - centre) <= 1, `${selector} shares the toolbar centre line at ${width}`);
  }
  const bar = await page.locator('[data-testid=bar-toggle]').boundingBox();
  assert.ok(bar!.x + bar!.width <= width, `right edge fits at ${width}`);
  const address = await page.locator('.address').boundingBox();
  const mode = await modes.boundingBox();
  assert.ok(mode!.x + mode!.width <= address!.x, `modes do not overlap the address bar at ${width}`);
}

for (const width of WIDTHS) {
  await page.setViewportSize({ width, height: HEIGHT });
  await page.waitForTimeout(400);
  await barShot('top-bar', width);
  await aligned(width);
}


await page.setViewportSize({ width: 1440, height: HEIGHT });
await page.waitForTimeout(400);

await page.locator('[data-testid=data-mode]').click();
await page.locator('[data-testid=data-ask]').waitFor();
await page.screenshot({ path: join(SHOTS, 'data-menu-1440.png'), clip: { x: 0, y: 0, width: 720, height: 200 } });
await page.locator('[data-testid=data-ask]').click();
await page.locator('[data-testid=data-panel]').waitFor();
await page.screenshot({ path: join(SHOTS, 'data-mode-1440.png') });

await modes.locator('[data-mode=design]').click();
await panel.pickAt('h2');
await page.locator('[data-testid=add-to-content]').waitFor({ timeout: 8000 });
await page.waitForTimeout(500);
const heading = (await frame.locator('h2').first().boundingBox())!;
await page.mouse.click(heading.x + 8, heading.y + 8, { button: 'right' });
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, 'add-to-content-menu-1440.png') });
await page.keyboard.press('Escape');
await page.screenshot({ path: join(SHOTS, 'add-to-content-link-1440.png') });

await page.locator('[data-testid=add-to-content]').click();
await page.locator('[data-testid=content-panel]').waitFor({ timeout: 8000 });
await page.locator('[data-field]').first().waitFor({ timeout: 8000 });
await page.waitForTimeout(1200);
assert.equal(await modes.locator('[data-mode=content]').getAttribute('aria-checked'), 'true');
assert.ok(await page.locator('[data-testid=selected-outline]').count(), 'the new field is outlined');
await page.screenshot({ path: join(SHOTS, 'content-mode-added-1440.png') });

await page.setViewportSize({ width: 1024, height: HEIGHT });
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, 'content-mode-1024.png') });

await page.setViewportSize({ width: 1440, height: HEIGHT });
await modes.locator('[data-mode=design]').click();
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, 'design-mode-1440.png') });
await panel.close();
process.exit(0);
