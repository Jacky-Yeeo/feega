import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AccountState, ToView } from '../src/messages.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SUFFIX = process.env.LIGHT ? 'light' : 'dark';
const SITE = fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 1500;
const LIVE = 'https://client.example.com';
const STUDIO = 'https://oh.feega.app/studio/client.example.com';
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'handoff-menu-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);

const shot = async (name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
};
const account = (state: AccountState) => panel.reply({ kind: ToView.Account, state, email: state === AccountState.SignedIn ? 'agency@example.com' : undefined });
const facts = (studio: string | null, code: 'installed' | 'missing', role: string | null = 'admin', site: string | null = LIVE) => panel.reply({ kind: ToView.HandoffFacts, facts: { site, studio, role, code, keyNames: ['API_TOKEN'] } });
const open = async (studio: string | null, code: 'installed' | 'missing', role: string | null = 'admin', site: string | null = LIVE) => {
  await page.locator('[data-testid=handoff-button]').click();
  await page.locator('[data-testid=handoff-popover]').waitFor();
  await page.waitForTimeout(600);
  await facts(studio, code, role, site);
  await page.waitForTimeout(300);
};
const close = async () => {
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=handoff-popover]').waitFor({ state: 'detached' });
};
const text = (id: string) => page.locator(`[data-testid=${id}]`).textContent();
const count = (id: string) => page.locator(`[data-testid=${id}]`).count();

const order = (await page.locator('.tb-right button').allTextContents()).map((t) => t.trim());
assert.ok(order.indexOf('Handoff') === order.indexOf('Share') + 1, `Handoff sits right of Share: ${order.join('|')}`);

await account(AccountState.SignedOut);
await open(null, 'missing');
assert.equal(await count('handoff-signin'), 1, 'signed out offers sign in');
assert.equal(await count('handoff-setup'), 0);
await shot('v2-1-signed-out');
await close();

await account(AccountState.SignedIn);
await open(null, 'missing');
assert.equal(await text('handoff-studio-state'), 'Not set up');
assert.equal(await page.locator('[data-testid=handoff-site]').inputValue(), LIVE);
assert.equal(await page.locator('[data-testid=handoff-setup]').isDisabled(), false);
assert.equal(await text('handoff-setup'), 'Set up Studio');
assert.equal(await page.locator('[data-testid=handoff-keys]').isChecked(), true);
assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'handoff-email', 'focus lands on the first empty input');
await shot('v3-1-empty-email');
await page.locator('[data-testid=handoff-email]').fill('a@client.com, b@client.com, nope');
assert.equal(await page.locator('[data-testid=handoff-setup]').isDisabled(), true);
assert.equal(await count('handoff-email-invalid'), 1);
await page.locator('[data-testid=handoff-email]').fill('a@client.com, b@client.com');
assert.equal(await text('handoff-setup'), 'Hand off to 2 clients');
await shot('v2-2-not-set-up');
await close();

await facts(null, 'missing', 'admin', null);
await open(null, 'missing', 'admin', null);
assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'handoff-site', 'no address: focus lands on the address');
await shot('v2-3-no-address');
await close();

await open(STUDIO, 'missing');
assert.equal(await count('handoff-recheck'), 1);
assert.equal(await count('handoff-studio'), 1);
assert.equal(await count('handoff-rerun'), 1);
await shot('v2-4-waiting');
await close();

await open(STUDIO, 'installed');
assert.equal(await text('handoff-studio-state'), 'Ready');
assert.equal(await count('handoff-invite'), 1);
await shot('v2-5-ready');
await close();

await facts(null, 'missing');
await open(null, 'missing', 'developer');
assert.equal(await count('handoff-setup'), 0);
await shot('v2-6-non-admin');
await close();

await open(null, 'missing');
await page.locator('[data-testid=handoff-email]').fill('name@client.com');
await page.locator('[data-testid=handoff-setup]').click();
await page.locator('[data-testid=invite-dialog]').waitFor();
await panel.reply({ kind: ToView.InvitePrepared, state: { repo: 'agency/client-site', branch: 'main', site: LIVE, keyNames: [], role: 'admin' } });
await page.waitForTimeout(400);
assert.equal(await page.locator('[data-testid=invite-form]').count(), 0, 'the dialog shows progress, not a second form');
await shot('v2-7-progress');

console.log('handoff menu shots ok');
await panel.close();
