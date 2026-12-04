import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const ROOT = process.env.INSPECT_APP_ROOT!;
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const MODE = process.env.MODE ?? 'tailwind';
const TARGET = process.env.TARGET ?? 'h1';
const STYLES = MODE === 'tailwind' ? 'src/index.css' : 'src/App.module.css';
const WRITTEN = MODE === 'tailwind' ? /animate-\[fade-in_300ms_ease-out\]/ : /animation: fade-in 300ms ease-out/;
const WRITTEN_SLOW = MODE === 'tailwind' ? /fade-in_600ms_ease-out/ : /animation: fade-in 600ms ease-out/;
const SOURCE = MODE === 'tailwind' ? 'src/App.jsx' : STYLES;

const panel = await openPanel(ROOT);
const { page } = panel;
const snap = (name: string) => page.screenshot({ path: join(SHOTS, `${MODE}-${process.env.MOTION_ON ? 'motion-on' : 'motion-off'}-${name}.png`) });
const settle = (ms = 1200) => page.waitForTimeout(ms);

await panel.pickAt(TARGET);
if (process.env.MOTION_ON) {
  await page.locator('[data-testid=animations-empty]').waitFor();
}
await page.locator('[data-testid=add-animation]').waitFor();
await snap('01-no-animations');

await page.locator('[data-testid=add-animation]').click();
await page.locator('[data-testid=animation-row]').waitFor({ timeout: 15_000 });
assert.match(read(SOURCE), WRITTEN);
assert.match(read(STYLES), /@keyframes fade-in/);
await settle();
await snap('02-added-in-section-and-timeline');
assert.equal(await page.locator('[data-testid=motion-track]').count() > 0, true);

await page.locator('[data-testid=animation-row]').first().click();
const duration = page.locator('[data-testid=motion-duration]');
await duration.fill('600');
await duration.press('Enter');
await duration.blur();
await settle(2000);
assert.match(read(SOURCE), WRITTEN_SLOW);
await snap('03-duration-edited');

await page.locator('button[title^=Undo]').click();
await settle(2000);
assert.match(read(SOURCE), WRITTEN);
await page.locator('button[title^=Undo]').click();
await settle(2000);
assert.doesNotMatch(read(SOURCE), /fade-in/);
assert.doesNotMatch(read(STYLES), /fade-in/);
await page.locator('[data-testid=animations-empty]').waitFor();
await snap('04-undone-in-one-step');

await panel.close();
console.log('ok');
