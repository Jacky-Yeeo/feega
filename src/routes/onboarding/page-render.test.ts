import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { AUDIENCES, Audience, inviteRoles, ROLES, startFor } from '$lib/onboarding/profile';
import Profile from './profile/+page.svelte';
import Team from './team/+page.svelte';

const profile = render(Profile, { props: { data: { next: '/app' }, form: null } as never }).body;

describe('the profile step', () => {
  it('draws one card per role and per audience, not a dropdown', () => {
    expect(profile).not.toContain('<select');
    expect((profile.match(/name="role"/g) ?? []).length).toBe(ROLES.length);
    expect((profile.match(/name="audience"/g) ?? []).length).toBe(AUDIENCES.length);
  });

  it('asks both questions and can be skipped', () => {
    expect(profile).toContain('What do you do?');
    expect(profile).toContain('Who do you build for?');
    expect(profile).toContain('data-testid="profile-skip"');
  });
});

describe('the team step', () => {
  const teamFor = (audience: Audience | null) =>
    render(Team, { props: { data: { next: '/app', roles: inviteRoles(audience), start: startFor(audience), max: 5 }, form: null } as never }).body;

  it('promises the month of Cloud and can be skipped', () => {
    const body = teamFor(null);

    expect(body).toContain('They get a month of Feega Cloud free when they join.');
    expect(body).toContain('data-testid="team-skip"');
  });

  it('shows Handoff and Studio to Clients, with the content editor choice', () => {
    const body = teamFor(Audience.Clients);

    expect(body).toContain('data-kind="handoff"');
    expect(body).toContain('docs.feega.app/more/invite-client/');
    expect(body).toContain('Content editor');
  });

  it('shows the editor basics to everyone else, with no role choice', () => {
    const body = teamFor(Audience.Me);

    expect(body).toContain('data-kind="editor"');
    expect(body).not.toContain('Content editor');
  });
});
