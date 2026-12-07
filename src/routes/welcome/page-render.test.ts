import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import { TOUR_STEPS, TourStep } from '$lib/onboarding/tour';
import { GITHUB_URL, SOCIAL_LINKS } from '../../../packages/site-theme/social.mjs';
import Page from './+page.svelte';

const body = render(Page, { props: { data: { mode: 'first' }, form: null } as never }).body;

describe('the welcome tour page', () => {
  it('opens on what Feega is and can be skipped', () => {
    expect(body).toContain('Select an element in your running app, edit it, and the change lands in your code.');
    expect(body).toContain('Step 1 of 5');
    expect(body).toContain('data-testid="tour-skip"');
    expect(body).toContain('value="dismissed"');
  });

  it('has a support step that links the repository and the socials', () => {
    expect(TOUR_STEPS.at(-1)).toBe(TourStep.Support);
    expect(SOCIAL_LINKS.map((link) => link.href)).toContain(GITHUB_URL);
  });
});

describe('the replayed tour', () => {
  it('posts to a finish that keeps the saved status', () => {
    const replay = render(Page, { props: { data: { mode: 'replay' }, form: null } as never }).body;

    expect(replay).toContain('action="?/finish&amp;replay=1"');
    expect(body).toContain('action="?/finish"');
  });
});
