import { OrgRoleName, type OrgRole } from '$lib/org-roles';

export enum Role {
  Developer = 'developer',
  Designer = 'designer',
  Founder = 'founder',
  Other = 'other'
}

export enum Audience {
  Me = 'me',
  Clients = 'clients',
  Startup = 'startup',
  Company = 'company'
}

export enum StartKind {
  Editor = 'editor',
  Handoff = 'handoff'
}

export const ROLES: readonly Role[] = [Role.Developer, Role.Designer, Role.Founder, Role.Other];
export const AUDIENCES: readonly Audience[] = [Audience.Me, Audience.Clients, Audience.Startup, Audience.Company];

export const ROLE_LABEL: Record<Role, string> = {
  [Role.Developer]: 'Developer',
  [Role.Designer]: 'Designer',
  [Role.Founder]: 'Founder',
  [Role.Other]: 'Other'
};

export const AUDIENCE_LABEL: Record<Audience, { title: string; hint: string }> = {
  [Audience.Me]: { title: 'Just me', hint: 'A personal project' },
  [Audience.Clients]: { title: 'Clients', hint: 'Freelance or agency' },
  [Audience.Startup]: { title: 'A startup', hint: 'A small team' },
  [Audience.Company]: { title: 'A larger company', hint: 'Many people and products' }
};

export const OTHER_MAX_CHARS = 80;
export const MAX_TEAM_INVITES = 5;

const EMAIL_SEPARATOR = /[\s,;]+/;

export type Answers = { role: Role; audience: Audience; roleOther: string | null };

export type StartCard = { kind: StartKind; title: string; body: string; links: { label: string; href: string }[] };

const START_OF: Record<Audience, StartKind> = {
  [Audience.Me]: StartKind.Editor,
  [Audience.Clients]: StartKind.Handoff,
  [Audience.Startup]: StartKind.Editor,
  [Audience.Company]: StartKind.Editor
};

const START_CARD: Record<StartKind, StartCard> = {
  [StartKind.Editor]: {
    kind: StartKind.Editor,
    title: 'Start with the editor',
    body: 'Open your app, click an element and edit it. Every change lands in your code.',
    links: [{ label: 'Get started', href: 'https://docs.feega.app/getting-started/' }]
  },
  [StartKind.Handoff]: {
    kind: StartKind.Handoff,
    title: 'Hand the site to your client',
    body: 'Invite a client to edit text and images in Feega Studio. You review every change as a pull request.',
    links: [
      { label: 'Invite a client', href: 'https://docs.feega.app/more/invite-client/' },
      { label: 'Feega for agencies', href: 'https://www.feega.app/agencies' }
    ]
  }
};

const DEFAULT_INVITE_ROLES: readonly OrgRole[] = [OrgRoleName.Developer];

const INVITE_ROLES: Partial<Record<Audience, readonly OrgRole[]>> = {
  [Audience.Clients]: [OrgRoleName.Developer, OrgRoleName.ContentEditor]
};

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

export const isAudience = (value: unknown): value is Audience => AUDIENCES.includes(value as Audience);

export function answersOf(input: { role?: unknown; audience?: unknown; other?: unknown }): Answers | null {
  if (!isRole(input.role) || !isAudience(input.audience)) {
    return null;
  }

  const other = input.role === Role.Other && typeof input.other === 'string' ? input.other.trim().slice(0, OTHER_MAX_CHARS) : '';

  return { role: input.role, audience: input.audience, roleOther: other || null };
}

export const startFor = (audience: Audience | null): StartCard => START_CARD[audience ? START_OF[audience] : StartKind.Editor];

export const inviteRoles = (audience: Audience | null): readonly OrgRole[] => (audience && INVITE_ROLES[audience]) || DEFAULT_INVITE_ROLES;

export function emailsOf(raw: string): string[] {
  const emails = raw
    .split(EMAIL_SEPARATOR)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(emails)].slice(0, MAX_TEAM_INVITES);
}
