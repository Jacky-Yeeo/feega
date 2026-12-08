import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import EnvVars from './EnvVars.svelte';

const draw = (editor: boolean) => render(EnvVars, { props: { project: '33333333-3333-4333-8333-333333333333', editor } }).body;

describe('environment variables section', () => {
  it('is masked from Clarity and kept out of PostHog capture', () => {
    const body = draw(true);

    expect(body).toMatch(/<section[^>]*data-clarity-mask="True"/);
    expect(body).toMatch(/<section[^>]*data-ph-no-capture/);
    expect(body).toMatch(/<section[^>]*class="[^"]*ph-no-capture/);
  });

  it('masks the view-only message the same way', () => {
    expect(draw(false)).toMatch(/<section[^>]*data-clarity-mask="True"/);
  });

  it('takes the value in a password field that browsers do not fill or save', () => {
    const value = draw(true).match(/<input[^>]*name="value"[^>]*>/)?.[0] ?? '';

    expect(value).toContain('type="password"');
    expect(value).toContain('autocomplete="new-password"');
  });
});
