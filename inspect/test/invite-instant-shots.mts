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

const PREPARED = { repo: 'acme/site', branch: 'main', site: 'https://client.com', keyNames: [] };
const form = page.locator('[data-testid=invite-form]');

await panel.reply({ kind: ToView.InvitePrepared, state: PREPARED });
await form.waitFor();
assert.equal(await page.locator('[data-testid=invite-loading]').count(), 0, 'no full-screen loading');
await shot('instant-1-form');

await page.locator('[data-testid=invite-email]').fill('bea@client.com');
await page.locator('[data-testid=invite-submit]').click();
await page.locator('[data-testid=invite-submit] .spinner').waitFor();
await shot('instant-2-waiting');

await panel.reply({ kind: ToView.InviteAccountState, account: { ok: false, message: "Can't reach Feega right now. Your project is fine. Try again in a moment.", action: 'retry' } });
await page.locator('[data-testid=invite-account-problem]').waitFor();
await shot('instant-3-unreachable');

await panel.reply({ kind: ToView.InviteAccountState, account: { ok: false, message: "Client invites aren't available on this Feega server yet.", action: 'none' } });
await shot('instant-4-not-available');

await panel.reply({ kind: ToView.InviteAccountState, account: { ok: false, message: 'Sign in to invite a client', action: 'sign-in' } });
await page.locator('[data-testid=invite-sign-in]').waitFor();
await shot('instant-5-signed-out');

await panel.reply({ kind: ToView.InvitePrepared, state: { ...PREPARED, repo: null } });
await page.locator('[data-testid=invite-blocked]').waitFor();
await shot('instant-6-no-remote');

await panel.close();
