import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const ROOT = process.env.INSPECT_APP_ROOT!;
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

const panel = await openPanel(ROOT);
const { page } = panel;
const snap = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const settle = (ms = 1200) => page.waitForTimeout(ms);

await panel.pickAt('h1');
await page.locator('[data-testid=animations-empty]').waitFor();
await snap('01-no-animations');

await page.locator('[data-testid=add-animation]').click();
await page.locator('[data-testid=animation-row]').waitFor({ timeout: 15_000 });
assert.match(read('src/App.jsx'), /Motion fixture/);
assert.match(read('src/App.jsx'), /<h1 className="text-4xl font-medium animate-\[fade-in_300ms_ease-out\]">/);
assert.match(read('src/index.css'), /@keyframes fade-in/);
await settle();
await snap('02-added-in-section-and-timeline');
assert.equal(await page.locator('[data-testid=motion-track]').count() > 0, true);

await page.locator('[data-testid=animation-row]').first().click();
const duration = page.locator('[data-testid=motion-duration]');
await duration.fill('600');
await duration.press('Enter');
await duration.blur();
await settle(2000);
assert.match(read('src/App.jsx'), /fade-in_600ms_ease-out/);
await snap('03-duration-edited');

await page.locator('button[title^=Undo]').click();
await settle(2000);
assert.match(read('src/App.jsx'), /fade-in_300ms_ease-out/);
await page.locator('button[title^=Undo]').click();
await settle(2000);
assert.doesNotMatch(read('src/App.jsx'), /fade-in/);
assert.doesNotMatch(read('src/index.css'), /fade-in/);
await page.locator('[data-testid=animations-empty]').waitFor();
await snap('04-undone-in-one-step');

await panel.close();
console.log('ok');
