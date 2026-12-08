import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import '$lib/i18n';
import AppShell from './AppShell.svelte';

const PROFILE = { name: 'Ada Lovelace', email: 'ada@example.com', avatarUrl: null };
const ORG = { id: 'org-1', name: 'Analytical', slug: 'analytical', role: 'owner' };
const WORKSPACES = [{ id: 'org-1', name: 'Analytical' }, { id: 'org-2', name: 'Babbage Co' }];
const children = createRawSnippet(() => ({ render: () => '<p data-testid="page">hello</p>' }));

const shell = (pathname: string, workspaces = WORKSPACES) => render(AppShell, { props: { profile: PROFILE, org: ORG, workspaces, pathname, children } }).body;

describe('app shell', () => {
  it('links Projects, Links, Studios, Team, Settings and Download in one nav, the sidebar on a desktop and the bottom bar on a phone', () => {
    const nav = shell('/app').match(/<nav[^>]*data-testid="app-nav"[\s\S]*?<\/nav>/)?.[0] ?? '';

    expect([...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/app', '/app/links', '/app/studios', '/app/team', '/app/settings/profile', 'https://www.feega.app/download']);
    expect([...nav.matchAll(/<span class="nav-text[^"]*">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual(['Projects', 'Links', 'Studios', 'Team', 'Settings', 'Download']);
  });

  it('marks only the current section', () => {
    const nav = shell('/app/links').match(/<nav[^>]*data-testid="app-nav"[\s\S]*?<\/nav>/)?.[0] ?? '';

    expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
    expect(nav).toMatch(/<a href="\/app\/links" aria-current="page"/);
  });

  it('keeps Projects marked inside a project', () => {
    expect(shell('/app/p/ada--site')).toMatch(/<a href="\/app" aria-current="page"/);
  });

  it('renders the page inside the shell', () => {
    expect(shell('/app')).toContain('data-testid="page"');
  });

  it('shows the current team and lets the user switch when there are several', () => {
    const body = shell('/app');

    expect(body).toContain('data-testid="team-switcher"');
    expect(body).toContain('Analytical');
  });

  it('opens the team menu even with one team', () => {
    const body = shell('/app', [WORKSPACES[0]]);

    expect(body).toContain('data-testid="team-switcher"');
    expect(body).not.toContain('data-testid="team-name"');
  });

  it('shows the account', () => {
    expect(shell('/app')).toContain('data-testid="account-menu"');
  });
});

describe('app shell account chip', () => {
  const chip = (profile: { name: string; email: string; avatarUrl: string | null }) =>
    render(AppShell, { props: { profile, org: ORG, workspaces: WORKSPACES, pathname: '/app', children } }).body.match(/data-testid="account-menu"[\s\S]*?<\/button>/)?.[0] ?? '';

  it('shows the profile picture when there is one', () => {
    expect(chip({ ...PROFILE, avatarUrl: 'https://s.co/a.webp' })).toContain('<img src="https://s.co/a.webp"');
  });

  it('falls back to the initial', () => {
    expect(chip(PROFILE)).not.toContain('<img');
  });
});
