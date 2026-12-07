import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const REPO = fileURLToPath(new URL('../..', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

process.env.DATA_FENCE = REPO;
const panel = await openPanel(join(REPO, 'landing'), process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
await page.setViewportSize({ width: Number(process.env.WIDTH ?? 1440), height: 900 });
await page.waitForTimeout(2500);

await page.locator('[data-testid=data-mode]').click();

const pick = async (title: string) => {
  await page.locator('[data-testid=data-list-item]', { hasText: title }).click();
  await page.locator('[data-testid=data-view]').waitFor();
  await page.waitForTimeout(600);
};

await pick('Changelog entries');
assert.equal(await page.locator('[data-testid=data-cell-input]').count(), 0, 'read-only view has no editors');
assert.match((await page.locator('[data-testid=data-source]').textContent()) ?? '', /Read only/);
assert.ok((await page.locator('[data-testid=data-row]').count()) > 20, 'changelog rows');
await page.screenshot({ path: join(SHOTS, `11-landing-changelog-${process.env.LIGHT ? 'light' : 'dark'}-${process.env.WIDTH ?? 1440}.png`) });

await pick('Analytics events');
assert.ok((await page.locator('[data-testid=data-row]').count()) >= 10, 'event rows');
await page.screenshot({ path: join(SHOTS, `12-landing-events-${process.env.LIGHT ? 'light' : 'dark'}-${process.env.WIDTH ?? 1440}.png`) });

await panel.close();
process.exit(0);
