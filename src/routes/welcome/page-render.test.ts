import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import Page from './+page.svelte';

const body = render(Page, { props: { data: {}, form: null } as never }).body;

describe('the welcome tour page', () => {
  it('opens on what Feega is and can be skipped', () => {
    expect(body).toContain('Select an element in your running app, edit it, and the change lands in your code.');
    expect(body).toContain('Step 1 of 4');
    expect(body).toContain('data-testid="tour-skip"');
    expect(body).toContain('value="dismissed"');
  });
});
