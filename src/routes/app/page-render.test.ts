import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import Page from './+page.svelte';
import { DOWNLOADS } from '$lib/desktop-downloads';
import { PresenceKind, type ProjectCard } from '$lib/projects/card';
import { AGENT_PROMPT, CLAUDE_CODE_COMMAND, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND, claudeConnectorLink } from '../../../packages/connect/src/connect';

const CARD: ProjectCard = {
  id: 'p1',
  name: 'Landing',
  framework: 'next',
  repo: 'ada/site',
  branch: 'main',
  presence: [{ kind: PresenceKind.Cloud, who: 'Marco', avatar: null }],
  liveLinkId: null,
  at: '2026-12-03T10:00:00Z'
};

function page(projects: ProjectCard[]) {
  return render(Page, { props: { data: { projects }, form: null } as never }).body;
}

describe('the /app download card', () => {
  it('leads the page when there are no projects', () => {
    const body = page([]);

    expect(body.indexOf('data-testid="download-first"')).toBeLessThan(body.indexOf('data-testid="start-new"'));
    expect(body).toContain('Feega runs on your computer');
    expect(body).toContain('We emailed you the download link');
    expect(body).toContain('npx feega');
    DOWNLOADS.forEach(({ href }) => expect(body).toContain(`href="${href}"`));
  });

  it('is gone once there is a project', () => {
    expect(page([CARD])).not.toContain('download-first');
  });
});

describe('the /app projects page', () => {
  it('has one lowercase title', () => {
    expect(page([])).toMatch(/<h1[^>]*>projects<\/h1>/);
  });

  it('tells how to get a first project and leads to the repo picker', () => {
    const body = page([]);

    expect(body).toContain('No projects yet. Open one with npx feega, the desktop app or the VS Code extension, signed in.');
    expect(body).toContain('href="/app/p/new"');
    expect(body).toMatch(/<a[^>]*href="\/app\/p\/new"[^>]*data-sveltekit-reload/);
    expect(body).toContain('>Open repo<');
  });

  it('starts a new project or opens a repo only from the two big cards', () => {
    const body = page([CARD]);

    expect(body).not.toContain('fd-pill');
    expect(body).toMatch(/data-testid="start-new"/);
    expect(body).toMatch(/data-testid="start-open"/);
    expect(body.match(/href="\/app\/new"/g)).toHaveLength(1);
    expect(body.match(/href="\/app\/p\/new"/g)).toHaveLength(1);
  });

  it('draws the start cards like the desktop: framework logos on blue, a pixel folder on orange', () => {
    const body = page([CARD]);
    const newCard = body.match(/<a[^>]*data-testid="start-new"[\s\S]*?<\/a>/)?.[0] ?? '';
    const openCard = body.match(/<a[^>]*data-testid="start-open"[\s\S]*?<\/a>/)?.[0] ?? '';

    expect(newCard).toMatch(/class="logos[ "]/);
    expect(newCard.match(/<svg/g)?.length).toBeGreaterThanOrEqual(6);
    expect(openCard).toContain('shape-rendering="crispEdges"');
    expect(openCard).toContain('fill="#ff5100"');
    expect(openCard).not.toContain('lucide');
  });

  it('draws one card per project and no empty state', () => {
    const body = page([CARD, { ...CARD, id: 'p2', name: 'Docs' }]);

    expect(body.match(/data-testid="project-card"/g)).toHaveLength(2);
    expect(body).not.toContain('No projects yet');
  });

  it('offers one Add to Claude.ai link that opens in a new tab', () => {
    const body = page([CARD]);
    const links = body.match(/<a[^>]*data-testid="add-to-claude"[^>]*>/g) ?? [];

    expect(links).toHaveLength(1);
    expect(links[0]).toContain(`href="${claudeConnectorLink().replaceAll('&', '&amp;')}"`);
    expect(links[0]).toContain('target="_blank"');
    expect(links[0]).toContain('rel="noopener noreferrer"');
  });

  it('shows the Claude Code command, the plugin and the prompt, each with a copy button', () => {
    const body = page([]);

    for (const text of [CLAUDE_CODE_COMMAND, PLUGIN_MARKETPLACE_COMMAND, PLUGIN_INSTALL_COMMAND, AGENT_PROMPT]) {
      expect(body).toContain(text);
    }
    expect(body.match(/data-testid="connect-copy"/g)).toHaveLength(3);
    expect(body).toContain('data-testid="connect-logos"');
    expect(body).not.toMatch(/token/i);
  });

  it('has no create form', () => {
    expect(page([])).not.toContain('<form');
  });
});

describe('the /app tour card', () => {
  it.each([[[]], [[CARD]]])('offers the replay of the tour with %j projects', (projects) => {
    const body = page(projects);

    expect(body).toContain('data-testid="tour-card"');
    expect(body).toContain('href="/welcome?replay=1"');
    expect(body).toContain('Watch the tour');
  });
});
