import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!, DARK);
const { page } = panel;
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(400);

await page.locator('[data-testid=data-mode]').click();
await page.locator('[data-testid=data-copy-prompt]').waitFor();
await page.screenshot({ path: join(SHOTS, 'data-menu.png'), clip: { x: 0, y: 0, width: 720, height: 220 } });

await page.locator('[data-testid=data-copy-prompt]').click();
await page.locator('[data-testid=data-copy-prompt][data-copy=copied]').waitFor();
await page.screenshot({ path: join(SHOTS, 'data-menu-copied.png'), clip: { x: 0, y: 0, width: 720, height: 220 } });
const copiedText = await page.evaluate(() => navigator.clipboard.readText());
console.log('clipboard chars', copiedText.length, copiedText.slice(0, 40));
await panel.close();
process.exit(0);
