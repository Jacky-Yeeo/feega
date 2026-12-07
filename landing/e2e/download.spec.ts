import { expect, test } from '@playwright/test';

const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const MAC_DMG = /Feega-mac-arm64\.dmg/;
const DOWNLOAD_TIMEOUT_MS = 30_000;

test.use({ userAgent: MAC_UA });

test('the hero download button starts the file', async ({ page }) => {
  await page.goto('/');

  const button = page.locator('.install a.main').first();
  await expect(button).toHaveAttribute('href', /\/download\/thanks\?target=dmg_apple_silicon/);

  const started = page.waitForEvent('download', { timeout: DOWNLOAD_TIMEOUT_MS });
  await button.click();

  expect((await started).url()).toMatch(MAC_DMG);
});

test('the thanks page starts the file for a known target', async ({ page }) => {
  const started = page.waitForEvent('download', { timeout: DOWNLOAD_TIMEOUT_MS });
  await page.goto('/download/thanks?target=dmg_apple_silicon');

  expect((await started).url()).toMatch(MAC_DMG);
});
