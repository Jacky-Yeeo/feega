import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.SHOTS_DIR!;
const STEPS = ['welcome', 'local-agents', 'live-share', 'relay', 'sign-in', 'support'];
const SCHEMES = ['dark'] as const;
const STYLES = ['../../packages/desktop-ui/tokens.css', '../src/renderer/fonts.css', '../../inspect/src/webview/tab-bar.css', '../src/renderer/style.css'];

mkdirSync(SHOTS, { recursive: true });

const entry = `
import { onboardingView } from ${JSON.stringify(here('../src/renderer/onboarding.ts'))};
const state = { email: null, signingIn: false };
const deps = {
  signIn: async () => {}, cancelSignIn: async () => {}, openUrl: async () => {}, copy: async () => {},
  detectAgents: async () => [{ id: 'claude', label: 'Claude Code', installed: true, install: '', adapter: false }, { id: 'codex', label: 'Codex', installed: true, install: '', adapter: false }, { id: 'gemini', label: 'Gemini CLI', installed: false, install: '', adapter: false }],
  finish: async () => { window.__finished = true; },
  changed: () => mount()
};
const mount = () => { document.getElementById('main').replaceChildren(onboardingView(state, deps).build()); };
window.mount = mount;
mount();
`;

const bundle = await build({ stdin: { contents: entry, resolveDir: here('..'), loader: 'ts' }, bundle: true, write: false, format: 'iife', platform: 'browser', target: 'chrome130' });
const script = bundle.outputFiles[0].text;
const css = STYLES.map((file) => readFileSync(here(file), 'utf8')).join('\n');

const browser = await chromium.launch();
for (const scheme of SCHEMES) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 }, colorScheme: scheme });
  await page.setContent(`<html><head><style>${css}</style></head><body><header id="bar" class="tab-bar"></header><main id="main"></main></body></html>`);
  await page.addScriptTag({ content: script });

  for (const [at, name] of STEPS.entries()) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(SHOTS, `${at + 1}-${name}-${scheme}.png`) });
    if (at < STEPS.length - 1) {
      await page.getByRole('button', { name: 'next' }).click();
    }
  }
  await page.getByRole('button', { name: 'Start designing' }).click();
  console.log(scheme, 'finished', await page.evaluate(() => (window as any).__finished));
  await page.close();
}
await browser.close();
