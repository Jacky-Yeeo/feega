import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import InstallCta from './InstallCta.svelte';
import { SIGN_IN_URL } from './links';

const html = (place: string) => render(InstallCta, { props: { id: `${place}-install`, place } }).body;

describe('InstallCta mobile sign in', () => {
  it.each(['hero', 'closing'])('links %s to sign in with its own event', (place) => {
    const body = html(place);

    expect(body).toContain('sign in for free');
    expect(body).toContain(`href="${SIGN_IN_URL}"`);
    expect(body).toContain('data-event="sign_in_click"');
    expect(body).toContain(`&quot;place&quot;:&quot;${place}&quot;`);
  });

  it('keeps the download menu for desktop', () => {
    expect(html('hero')).toContain('More ways to install');
  });
});
