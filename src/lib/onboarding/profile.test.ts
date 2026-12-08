import { describe, expect, it } from 'vitest';
import { OrgRoleName } from '$lib/org-roles';
import { answersOf, emailsOf, Audience, AUDIENCES, inviteRoles, Role, ROLES, startFor, StartKind } from './profile';

describe('profile answers', () => {
  it('accepts one role and one audience', () => {
    expect(answersOf({ role: 'designer', audience: 'clients' })).toEqual({ role: Role.Designer, audience: Audience.Clients, roleOther: null });
  });

  it.each([
    [{ role: 'astronaut', audience: 'me' }],
    [{ role: 'developer', audience: 'everyone' }],
    [{ role: '', audience: '' }],
    [{}]
  ])('refuses %j', (input) => {
    expect(answersOf(input)).toBeNull();
  });

  it('keeps the free text only for Other, trimmed and capped', () => {
    expect(answersOf({ role: 'other', audience: 'me', other: `  ${'x'.repeat(200)}  ` })?.roleOther).toHaveLength(80);
    expect(answersOf({ role: 'developer', audience: 'me', other: 'ignored' })?.roleOther).toBeNull();
    expect(answersOf({ role: 'other', audience: 'me', other: '   ' })?.roleOther).toBeNull();
  });
});

describe('first screen rule table', () => {
  it('every audience has a start', () => {
    for (const audience of AUDIENCES) {
      expect(startFor(audience).links.length).toBeGreaterThan(0);
    }
  });

  it('Clients land on Handoff and Studio', () => {
    const start = startFor(Audience.Clients);

    expect(start.kind).toBe(StartKind.Handoff);
    expect(start.links.map((link) => link.href)).toEqual(['https://docs.feega.app/more/invite-client/', 'https://www.feega.app/agencies']);
  });

  it.each(AUDIENCES.filter((audience) => audience !== Audience.Clients))('%s lands on the editor basics', (audience) => {
    expect(startFor(audience).kind).toBe(StartKind.Editor);
  });

  it('no audience yet lands on the editor basics', () => {
    expect(startFor(null).kind).toBe(StartKind.Editor);
  });
});

describe('invite roles', () => {
  it('invites developers by default', () => {
    for (const audience of [...AUDIENCES, null]) {
      expect(inviteRoles(audience)[0]).toBe(OrgRoleName.Developer);
    }
  });

  it('offers content editor to Clients only', () => {
    expect(inviteRoles(Audience.Clients)).toContain(OrgRoleName.ContentEditor);
    expect(inviteRoles(Audience.Me)).not.toContain(OrgRoleName.ContentEditor);
  });

  it('knows four roles and four audiences', () => {
    expect(ROLES).toHaveLength(4);
    expect(AUDIENCES).toHaveLength(4);
  });
});

describe('emailsOf', () => {
  it('splits on spaces, commas, semicolons and lines, lowercased, without repeats', () => {
    expect(emailsOf('A@x.co; b@x.co,\n a@x.co  c@x.co')).toEqual(['a@x.co', 'b@x.co', 'c@x.co']);
  });

  it('keeps five at most', () => {
    expect(emailsOf('a@x.co b@x.co c@x.co d@x.co e@x.co f@x.co')).toHaveLength(5);
  });
});
