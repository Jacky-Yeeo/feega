import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AccountState, ShareState, ToView } from '../src/messages.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const OUT = join(homedir(), 'Documents/feega-media/share-menu');
mkdirSync(OUT, { recursive: true });

const base = { kind: ToView.Share, state: ShareState.Idle, available: true, name: 'site', visibility: 'link', orgSharing: true, linkSharing: true, upgradeUrl: 'https://oh.feega.app/app', teamUrl: 'https://oh.feega.app/app', visitors: [], notice: false };
const person = (userId: string, name: string, role: string) => ({ userId, name, role, guest: false });
const STATES = {
  'signed-out': { account: AccountState.SignedOut, share: base },
  'signed-in': { account: AccountState.SignedIn, share: base },
  'signed-in-notice': { account: AccountState.SignedIn, share: { ...base, notice: true } },
  upgrade: { account: AccountState.SignedIn, share: { ...base, linkSharing: false, orgSharing: false } },
  live: {
    account: AccountState.SignedIn,
    share: { ...base, state: ShareState.Live, url: 'https://feega.link/s/k3j9x2mq7a', expiresAt: new Date(Date.now() + 3 * 3_600_000).toISOString(), visitors: [person('u1', 'Sara Rossi', 'editor'), person('u2', 'Luca Bianchi', 'viewer')] }
  }
};

for (const [themeName, theme] of [['dark', DARK], ['light', LIGHT]] as const) {
  const panel = await openPanel(process.env.INSPECT_APP_ROOT!, theme);
  const { page } = panel;
  if (themeName === 'light') {
    await page.evaluate(() => document.body.classList.replace('vscode-dark', 'vscode-light'));
  }
  for (const [name, s] of Object.entries(STATES)) {
    await panel.reply({ kind: ToView.Account, state: s.account, email: 'me@x.com' });
    await panel.reply(s.share);
    await page.waitForTimeout(300);
    await page.locator('[data-testid=share-button]').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${name}-${themeName}.png`), clip: { x: 900, y: 0, width: 540, height: 900 } });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await panel.close();
}
