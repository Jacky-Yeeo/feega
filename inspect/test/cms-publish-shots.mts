import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AccountState, ToHost, ToView, VisitorKind } from '../src/messages.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const WIDTH = 1440;
const HEIGHT = 900;
const SUFFIX = `${process.env.LIGHT ? 'light' : 'dark'}-${WIDTH}`;
const SITE = fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 1800;
mkdirSync(SHOTS, { recursive: true });

const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=Agency', '-c', 'user.email=agency@example.com', ...args], { cwd, encoding: 'utf8' }).trim();

const root = mkdtempSync(join(tmpdir(), 'cms-publish-'));
cpSync(SITE, root, { recursive: true });
writeFileSync(join(root, 'vercel.json'), '{}\n');
writeFileSync(join(root, 'about.html'), readFileSync(join(root, 'index.html'), 'utf8').replace('Plan your launch in an afternoon', 'About our small team'));
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n');
const bare = mkdtempSync(join(tmpdir(), 'cms-publish-remote-'));
git(bare, 'init', '-q', '--bare', '-b', 'main');
git(root, 'init', '-q', '-b', 'main');
git(root, 'add', '-A');
git(root, 'commit', '-q', '-m', 'Site');
git(root, 'remote', 'add', 'origin', bare);
git(root, 'push', '-q', '-u', 'origin', 'main');

const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
await page.waitForTimeout(1500);
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
};
const host = (message: object) => page.evaluate((m) => (window as unknown as { toHost: (m: object) => Promise<void> }).toHost(m), message);
const asClient = async () => panel.reply({ kind: ToView.Account, state: AccountState.SignedIn, email: 'cleo@client.example', visitor: { role: 'client', kind: VisitorKind.Member, url: 'https://share.example' } });
const asAgency = async () => panel.reply({ kind: ToView.Account, state: AccountState.SignedIn, email: 'agency@example.com' });
const subjects = () => git(root, 'log', 'main', '--format=%s', '-8');

await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=collections-bar]').waitFor();
await settle();
await page.locator('[data-testid=changes-toggle]').click();
await page.locator('[data-testid=cms-changes]').waitFor();
await page.locator('[data-testid=publish-settings] summary').click();
await settle(600);
await shot('1-policy-settings');

await page.locator('[data-testid=publish-settings] [data-kind=image] [data-decision=auto]').click();
await settle(1200);
assert.equal(JSON.parse(readFileSync(join(root, 'feega.content.json'), 'utf8')).publish.policy.image, 'auto', 'policy click reached the manifest');
await page.locator('[data-testid=publish-settings] [data-kind=image] [data-decision=approval]').click();
await settle(1200);
assert.equal(JSON.parse(readFileSync(join(root, 'feega.content.json'), 'utf8')).publish, undefined, 'back to the default leaves the manifest clean');
git(root, 'checkout', '--', 'feega.content.json');
await page.locator('[data-testid=changes-toggle]').click();

await asClient();
await settle(1200);

const headline = page.locator('[data-testid=page-form] .pf-field', { hasText: 'Headline' }).locator('input');
await headline.click();
await headline.press('End');
await page.keyboard.type(' and then some', { delay: 60 });
const frameTitle = () => page.frameLocator('[data-testid=app-frame]').locator('h1').textContent();
assert.match((await frameTitle()) ?? '', /and then some$/, 'the preview follows every keystroke');
assert.doesNotMatch(readFileSync(join(root, 'index.html'), 'utf8'), /and then some/, 'nothing was written yet');
assert.equal(await headline.evaluate((el) => el === document.activeElement), true, 'the caret stays in the form field');
await shot('7-preview-while-typing');
await headline.press('Escape');
await settle(400);
assert.doesNotMatch((await frameTitle()) ?? '', /and then some/, 'Escape restores the preview');
assert.doesNotMatch(readFileSync(join(root, 'index.html'), 'utf8'), /and then some/, 'Escape writes nothing');
await host({ kind: ToHost.ContentSet, id: 'hero.title', value: 'Ship before lunch' });
await host({ kind: ToHost.ContentSubmit, note: 'Spring headline' });
await settle(1500);
await host({ kind: ToHost.ContentSet, id: 'hero.cta.label', value: 'Start now' });
await host({ kind: ToHost.ContentSubmit });
await settle(1500);
await host({ kind: ToHost.ContentSet, id: 'hero.image', value: '/assets/office.svg' });
await host({ kind: ToHost.ContentSubmit, note: 'New office photo' });
await settle(1800);
assert.match(subjects(), /Content: changed headline on Hero/, 'the text change reached main');
assert.doesNotMatch(git(root, 'show', 'main:index.html'), /office\.svg/, 'the image did not reach main');
assert.equal(git(bare, 'rev-parse', 'main'), git(root, 'rev-parse', 'main'), 'the remote has what main has');

await page.locator('[data-testid=changes-toggle]').click();
await page.locator('[data-testid=publish-list]').waitFor();
assert.equal(await page.locator('[data-testid=page-dot][data-status=draft]').count(), 1, 'Home has a yellow dot while an image waits');
assert.ok((await page.locator('[data-testid=field-trail]').count()) >= 2, 'changed fields say who and when');
assert.ok((await page.locator('[data-testid=history-row]').count()) >= 3, 'the history lists the field changes');
const clientEntries = await page.locator('[data-testid=publish-entry]').count();
assert.equal(clientEntries, 3, 'client sees published, published and waiting');
assert.equal(await page.locator('[data-testid=live-notice]').textContent().then((t) => t?.includes('Your site updates in a minute or two')), true, 'Vercel notice');
assert.equal(await page.locator('[data-action=approve]').count(), 0, 'a client cannot approve');
await shot('2-client-changes-mixed');

await page.locator('[data-testid=publish-entry]', { hasText: 'Changed button text' }).locator('[data-action=undo-publish]').click();
await settle(2000);
assert.match(subjects(), /Revert: Changed button text on Hero/, 'undo made a revert commit');
assert.equal(git(bare, 'rev-parse', 'main'), git(root, 'rev-parse', 'main'), 'the revert was pushed');
assert.equal(await page.locator('[data-testid=publish-entry] [data-badge=reverted]').count(), 1, 'one entry shows Reverted');
await shot('3-undo-publish');

await asAgency();
await settle(1500);
await page.locator('[data-action=approve]').waitFor();
await page.locator('[data-testid=publish-entry][data-status=waiting] summary').click();
await settle(400);
await shot('4-agency-approval-list');

await page.locator('[data-action=approve]').click();
await settle(2500);
assert.match(git(root, 'show', 'main:index.html'), /office\.svg/, 'approve merged the image');
assert.equal(git(bare, 'rev-parse', 'main'), git(root, 'rev-parse', 'main'), 'the approval was pushed');
assert.equal(await page.locator('[data-testid=publish-entry] [data-badge=waiting]').count(), 0, 'nothing waits any more');
assert.equal(await page.locator('[data-testid=page-dot][data-status=published]').count(), 1, 'Home has a green dot once everything is live');
assert.equal(await page.locator('[data-testid=collection-page]', { hasText: 'About' }).locator('[data-testid=page-dot]').count(), 0, 'an untouched page has no dot');
await shot('5-after-approval');
await page.locator('[data-testid=history-panel]').scrollIntoViewIfNeeded();
await shot('6-history-panel');

const heroImg = page.frameLocator('[data-testid=app-frame]').locator('img').first();
await page.locator('[data-testid=page-form] [data-testid=form-file]').first().setInputFiles({ name: 'new-hero.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64') });
const instant = await heroImg.getAttribute('src', { timeout: 500 }).catch(() => 'gone');
console.log('src right after choosing:', instant);
await page.waitForTimeout(250);
await shot('8-picture-instant');
assert.match(instant ?? '',  /^blob:/, 'the chosen picture showed in the preview before the upload finished');

await panel.close();
rmSync(root, { recursive: true, force: true });
rmSync(bare, { recursive: true, force: true });
console.log('done');
process.exit(0);
