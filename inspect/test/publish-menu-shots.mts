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

const root = mkdtempSync(join(tmpdir(), 'publish-menu-'));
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
const facts = (studio: string | null, role: string | null = 'admin') => panel.reply({ kind: ToView.PublishFacts, facts: { site: LIVE, studio, role } });
const team = (changed: number) =>
  panel.reply({
    kind: ToView.ContentState,
    state: {
      fields: [], problems: [], branch: 'main', base: 'main', review: 'editing', entries: [], policy: { text: 'approval' }, deploy: 'main', site: null, remote: true, drafts: [],
      team: { origin: LIVE, slug: 'client' },
      changed: Array.from({ length: changed }, (_, i) => ({ id: `f${i}`, label: 'Headline', group: '/', type: 'text', file: 'index.html', was: 'a', now: 'b', by: 'cleo@client.example', time: 1 }))
    }
  });
const open = async (studio: string | null, changed: number) => {
  await page.locator('[data-testid=publish-button]').click();
  await page.locator('[data-testid=publish-popover]').waitFor();
  await page.waitForTimeout(600);
  await facts(studio);
  await team(changed);
  await page.waitForTimeout(300);
};
const close = async () => {
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=publish-popover]').waitFor({ state: 'detached' });
};

const buttons = await page.locator('.tb-right > button, .tb-right button').allTextContents();
const order = buttons.map((t) => t.trim());
assert.ok(order.indexOf('Publish') === order.indexOf('Share') + 1, `Publish sits right of Share: ${order.join('|')}`);

await account(AccountState.SignedOut);
await open(null, 0);
assert.equal(await page.locator('[data-testid=publish-signin]').count(), 1, 'signed out offers sign in');
assert.equal(await page.locator('[data-testid=publish-changes]').count(), 0, 'signed out hides publish');
await shot('1-signed-out');
await close();

await account(AccountState.SignedIn);
await open(null, 0);
assert.equal(await page.locator('[data-testid=publish-registered]').textContent(), 'Not a Studio');
assert.equal(await page.locator('[data-testid=publish-changes]').isDisabled(), true, 'not a Studio locks publish');
await shot('2-not-a-studio');
await close();

await open(STUDIO, 0);
assert.equal(await page.locator('[data-testid=publish-changes]').isDisabled(), true, 'nothing pending locks publish');
assert.equal(await page.locator('[data-testid=publish-reason]').textContent(), 'Nothing to publish');
await shot('3-nothing-pending');
await close();

await open(STUDIO, 3);
assert.equal(await page.locator('[data-testid=publish-changes]').isDisabled(), false);
assert.equal(await page.locator('[data-testid=publish-count]').textContent(), '3');
assert.equal(await page.locator('[data-testid=publish-studio]').count(), 1);
await shot('4-registered-pending');

await page.locator('[data-testid=publish-invite]').click();
await page.locator('[data-testid=invite-dialog]').waitFor();
await shot('5-invite-opened');

console.log('publish menu shots ok');
await panel.close();
