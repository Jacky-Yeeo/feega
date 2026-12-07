import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));

import ThanksPage from '../../../routes/download/thanks/+page.svelte';
import ThanksPicker from './ThanksPicker.svelte';
import { DESKTOP_DMGS, DESKTOP_LINUX, DESKTOP_WINDOWS, DOWNLOAD_PATH, GITHUB_URL } from '../links';
import { DOWNLOAD_PAGE } from './index';
import { downloadFor, Os } from '../desktop-download';
import { SITE_PATHS } from '../paths';
import { robotsFor } from '../seo';
import { showsAskAi } from '../ask-ai/visibility';
import { sitemapXml } from '../sitemap';
import { DESKTOP_FILES, Mode, THANKS_PATH, thanksFor, thanksPath } from './thanks';

const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const EVENT_ATTRIBUTE = /data-event="([a-z_]+)"[^>]*?data-props="([^"]*)"/g;

const events = (html: string) => [...html.matchAll(EVENT_ATTRIBUTE)].map(([, name, props]) => [name, JSON.parse(props.replaceAll('&quot;', '"'))]);

describe('thanksFor', () => {
  it('maps every analytics target to its asset on the release', () => {
    expect(thanksFor('?target=dmg_apple_silicon', MAC_UA)).toMatchObject({ mode: Mode.Auto, file: { href: DESKTOP_DMGS[0].href } });
    expect(thanksFor('?target=dmg_intel', MAC_UA)).toMatchObject({ mode: Mode.Auto, file: { href: DESKTOP_DMGS[1].href } });
    expect(thanksFor('?target=windows_exe', MAC_UA)).toMatchObject({ mode: Mode.Auto, file: { href: DESKTOP_WINDOWS.href } });
    expect(thanksFor('?target=linux_appimage', MAC_UA)).toMatchObject({ mode: Mode.Auto, file: { href: DESKTOP_LINUX.href } });
  });

  it('knows exactly the targets the download buttons report', () => {
    expect(DESKTOP_FILES.map((f) => f.target)).toEqual(['dmg_apple_silicon', 'dmg_intel', 'windows_exe', 'linux_appimage']);
  });

  it('shows the picker and starts nothing for an unknown target', () => {
    expect(thanksFor('?target=floppy', MAC_UA)).toEqual({ mode: Mode.Pick, file: null });
  });

  it('shows the picker and starts nothing when the target is missing', () => {
    expect(thanksFor('', MAC_UA)).toEqual({ mode: Mode.Pick, file: null });
    expect(thanksFor('?target=', MAC_UA)).toEqual({ mode: Mode.Pick, file: null });
  });

  it('keeps the file but starts nothing on a phone', () => {
    expect(thanksFor('?target=dmg_apple_silicon', IPHONE_UA)).toMatchObject({ mode: Mode.Phone, file: { target: 'dmg_apple_silicon' } });
    expect(thanksFor('', IPHONE_UA).mode).toBe(Mode.Phone);
  });
});

describe('thanksPath', () => {
  it('carries the target in the query', () => {
    expect(thanksPath('windows_exe')).toBe('/download/thanks?target=windows_exe');
    expect(THANKS_PATH).toBe('/download/thanks');
  });
});

describe('download buttons', () => {
  it('lead to the thanks page instead of the file', () => {
    expect(downloadFor(Os.Mac).href).toBe(thanksPath('dmg_apple_silicon'));
    expect(downloadFor(Os.Windows).href).toBe(thanksPath('windows_exe'));
    expect(downloadFor(Os.Linux).href).toBe(thanksPath('linux_appimage'));
    expect(downloadFor(Os.Unknown).href).toBe(DOWNLOAD_PATH);
  });

  it('on the download page lead to the thanks page for every file', () => {
    const { mac, windows, linux } = DOWNLOAD_PAGE.desktop;
    const files: readonly { href: string; target: string }[] = [mac, windows, linux].flatMap((s) => [...s.files]);
    for (const file of files) {
      expect(file.href).toBe(thanksPath(file.target));
    }
  });
});

describe('thanks route', () => {
  it('is out of the index and out of the sitemap', () => {
    expect(robotsFor(THANKS_PATH)).toMatch(/^noindex, follow/);
    expect(SITE_PATHS).not.toContain(THANKS_PATH);
    expect(sitemapXml('pages')).not.toContain('thanks');
  });

  it('renders a lowercase title and the next steps', () => {
    const { body } = render(ThanksPage);

    expect(body).toContain('thanks for downloading feega');
    expect(body).toContain('open the app');
    expect(body).toContain('connect your agent');
  });

  it('counts no download of its own on load', () => {
    const { body } = render(ThanksPage);

    expect(events(body).filter(([name]) => name === 'download_click')).toEqual([]);
  });

  it('keeps the github star on the existing event', () => {
    const { body } = render(ThanksPage);

    expect(events(body)).toContainEqual(['github_click', { place: 'thanks' }]);
    expect(body).toContain(GITHUB_URL);
  });
});

describe('ask ai widget', () => {
  it('stays off the thanks page and on the others', () => {
    expect(showsAskAi(THANKS_PATH)).toBe(false);
    expect(showsAskAi('/download')).toBe(true);
    expect(showsAskAi('/')).toBe(true);
  });
});

describe('thanks picker', () => {
  it('counts a click once, with the target it starts', () => {
    const { body } = render(ThanksPicker);
    const clicks = events(body).filter(([name]) => name === 'download_click');

    expect(clicks.map(([, props]) => props)).toEqual(DESKTOP_FILES.map((f) => ({ target: f.target, place: 'thanks_picker' })));
  });
});
