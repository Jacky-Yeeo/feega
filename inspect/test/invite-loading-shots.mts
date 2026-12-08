import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AccountState, ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 1500;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'invite-loading-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);
const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await panel.reply({ kind: ToView.Account, state: AccountState.SignedIn, email: 'agency@example.com' });
await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=invite-client]').click();

const loading = page.locator('[data-testid=invite-loading]');
await loading.waitFor();
const spinner = loading.locator('.spinner');
assert.notEqual(await spinner.evaluate((el) => getComputedStyle(el).animationName), 'none', 'the spinner animates');
await shot('fix-1-loading');

await panel.reply({ kind: ToView.InvitePrepared, state: null, problem: 'Feega did not answer. Check your connection and try again' });
await page.locator('[data-testid=invite-retry]').waitFor();
await shot('fix-2-error');

await panel.reply({ kind: ToView.InvitePrepared, state: { repo: 'acme/site', branch: 'main', site: 'https://client.com', keyNames: [], role: 'admin' } });
await page.locator('[data-testid=invite-form]').waitFor();
await shot('fix-3-form');

await panel.close();
