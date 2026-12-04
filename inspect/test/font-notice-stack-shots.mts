import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ToView } from '../src/messages.ts';
import { openPanel } from './harness.mts';

const SHOTS = join(homedir(), 'Documents/feega-videos/shots/font-notice-stack');
const MISSING = 'Zzyzx Display';
const APP = process.env.INSPECT_APP_ROOT!;
const sheet = join(APP, 'style.css');
const original = readFileSync(sheet, 'utf8');
appendFileSync(sheet, `\nh1 {\n  font-family: '${MISSING}', sans-serif;\n}\n`);

const panel = await openPanel(APP);
const { page } = panel;

try {
  await page.evaluate((kind) => window.postMessage({ kind, notices: { whatsNew: null, update: '0.9.0', askEmail: false }, updateHow: 'Run npx feega@latest' }, '*'), ToView.Notices);
  const font = page.getByTestId('font-notice');
  await font.waitFor({ timeout: 60_000 });
  await page.getByTestId('update-notice').waitFor();
  await page.waitForTimeout(400);
  assert.ok((await font.innerText()).includes(MISSING));
  assert.equal(await font.getByTestId('close').count(), 1, 'one close, no Dismiss link');
  assert.equal(await font.getByText('Dismiss', { exact: true }).count(), 0);
  const left = (await page.locator('aside.left').boundingBox())!;
  const clip = { x: 0, y: left.y + left.height - 300, width: left.width + 20, height: 300 };
  await page.screenshot({ path: join(SHOTS, '1-font-and-update.png'), clip });

  await font.locator('[data-action=replace-font]').click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(SHOTS, '2-replace-picker.png'), clip: { ...clip, y: left.y + left.height - 520, height: 520 } });
  await page.keyboard.press('Escape');

  await font.getByTestId('close').click();
  await page.waitForTimeout(500);
  assert.equal(await page.getByTestId('font-notice').count(), 0, 'dismissed per family');
  assert.equal(await page.getByTestId('update-notice').count(), 1);
  await page.screenshot({ path: join(SHOTS, '3-after-dismiss.png'), clip });
  console.log('ok font notice stack');
} finally {
  writeFileSync(sheet, original);
  await panel.close();
}
process.exit(0);
