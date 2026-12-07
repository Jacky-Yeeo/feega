import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const STEPS = ['welcome', 'local', 'connect', 'signin', 'live-share', 'relay', 'support'];
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;

for (const theme of ['dark', 'light']) {
  if (theme === 'light') {
    await page.goto('http://127.0.0.1:5999/light');
    await page.locator('.overlay').waitFor();
  }
  await panel.reply({ kind: 'onboarding', state: 'pending' });
  await page.locator('[data-testid=onboarding]').waitFor();

  for (const [at, name] of STEPS.entries()) {
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SHOTS, `${at + 1}-${name}-${theme}.png`) });
    if (at < STEPS.length - 1) {
      await page.locator('[data-testid=onboarding-next]').click();
    }
  }
  assert.equal(await page.locator('[data-testid=onboarding-finish]').count(), 1);
  await page.locator('[data-testid=onboarding-finish]').click();
}
await panel.close();
