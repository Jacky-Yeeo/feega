import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import ProjectCardView from './ProjectCard.svelte';
import { PresenceKind, SandboxPhase, type ProjectCard } from '$lib/projects/card';

const CARD: ProjectCard = {
  id: 'p1',
  name: 'Landing',
  framework: 'next',
  repo: 'ada/site',
  branch: 'main',
  presence: [],
  liveLinkId: null,
  at: '2026-12-03T10:00:00Z'
};

const draw = (card: Partial<ProjectCard>) => render(ProjectCardView, { props: { project: { ...CARD, ...card }, now: new Date('2026-12-03T12:00:00Z') } }).body;

describe('project card', () => {
  it('shows the name, the framework, the repo and the branch', () => {
    const body = draw({});

    expect(body).toContain('Landing');
    expect(body).toContain('next');
    expect(body).toContain('ada/site');
    expect(body).toContain('main');
  });

  it('shows the picture of the person on a presence line', () => {
    const body = draw({ presence: [{ kind: PresenceKind.Cloud, who: 'Ada', avatar: 'https://s.co/a.webp' }] });

    expect(body).toMatch(/<img class="presence-face[^"]*" src="https:\/\/s\.co\/a\.webp"/);
  });

  it('shows one line per presence', () => {
    const body = draw({
      presence: [
        { kind: PresenceKind.Local, who: 'Andrea', avatar: null, device: 'MacBook' },
        { kind: PresenceKind.Sandbox, phase: SandboxPhase.Running, viewers: 2 }
      ]
    });

    expect(body).toContain('Andrea · running on MacBook');
    expect(body).toContain('Running · 2 viewing');
  });

  it('lights the dot only while the sandbox runs', () => {
    expect(draw({ presence: [{ kind: PresenceKind.Sandbox, phase: SandboxPhase.Paused, viewers: 0 }] })).toMatch(/class="dot[^"]*\bidle\b/);
    expect(draw({ presence: [{ kind: PresenceKind.Sandbox, phase: SandboxPhase.Running, viewers: 1 }] })).not.toMatch(/class="dot[^"]*\bidle\b/);
  });

  it('opens a project with a repo in the browser', () => {
    expect(draw({})).toContain('href="/app/p/ada--site?ref=main"');
  });

  it('opens the browser editor with a full page load, which the VM isolation needs', () => {
    expect(draw({})).toMatch(/<a[^>]*href="\/app\/p\/ada--site\?ref=main"[^>]*data-sveltekit-reload/);
  });

  it('opens the browser editor in a new tab, detached from the dashboard', () => {
    expect(draw({})).toMatch(/<a[^>]*href="\/app\/p\/ada--site\?ref=main"[^>]*target="_blank"[^>]*rel="noopener"/);
  });

  it('asks to push a project with no repo, and offers no browser link', () => {
    const body = draw({ repo: null, branch: null });

    expect(body).toContain('Push to GitHub to open in browser');
    expect(body).not.toContain('/app/p/');
  });

  it('leads with a single primary action', () => {
    expect(draw({}).match(/class="action [^"]*"/g)).toHaveLength(1);
    expect(draw({ repo: null, branch: null })).toContain('href="feega://open"');
  });

  it('keeps the other actions behind a more menu, only when there are any', () => {
    expect(draw({})).toContain('data-testid="card-more"');
    expect(draw({ repo: null, branch: null })).not.toContain('data-testid="card-more"');
    expect(draw({ repo: null, branch: null, liveLinkId: 'aaaaaaaaaa' })).toContain('data-testid="card-more"');
  });

  it('shows how long ago the project was touched', () => {
    expect(draw({})).toContain('2h ago');
  });

  it('draws the framework icon in the badge', () => {
    expect(draw({})).toMatch(/class="badge[^"]*">(<!--[^>]*-->)*<svg/);
    expect(draw({ framework: 'cobol' })).not.toMatch(/class="badge[^"]*">(<!--[^>]*-->)*<svg/);
  });
});
