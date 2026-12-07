import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';
import { Onboarding } from '../src/messages.ts';
import { Editor, SURFACE_ENV } from '../src/host/usage.ts';
import { terminalOnboardingStore } from '../src/host/onboarding.ts';

const SHOTS = process.env.SHOTS_DIR!;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;

const hostState = await terminalOnboardingStore({ [SURFACE_ENV]: Editor.Desktop }).read();
assert.equal(hostState, Onboarding.Seen);

await panel.reply({ kind: 'onboarding', state: hostState });
await page.waitForTimeout(500);
assert.equal(await page.locator('[data-testid=onboarding]').count(), 0);
await page.screenshot({ path: join(SHOTS, 'editor-in-desktop-no-onboarding.png') });

await panel.reply({ kind: 'onboarding', state: Onboarding.Pending });
await page.locator('[data-testid=onboarding]').waitFor();
await page.screenshot({ path: join(SHOTS, 'editor-outside-desktop-onboarding.png') });
await panel.close();
