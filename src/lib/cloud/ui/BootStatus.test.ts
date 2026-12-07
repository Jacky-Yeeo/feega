import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import BootStatus from './BootStatus.svelte';

const base = { repo: 'acme/site', phase: 'installing dependencies', failure: '', exit: null, refused: null, crash: null, onretry: () => undefined, log: () => '' };

const status = (props: Record<string, unknown> = {}) => render(BootStatus, { props: { ...base, ...props } as never }).body;

describe('the boot status', () => {
  it('while starting, is a bare loader with the project name and the step, no page chrome', () => {
    const body = status();

    expect(body).toContain('data-testid="boot-starting"');
    expect(body).toContain('>site<');
    expect(body).toContain('installing dependencies');
    expect(body).not.toMatch(/<h1/);
    expect(body).not.toContain('feega cloud');
  });

  it('says it could not start, with the cause and a way back', () => {
    const body = status({ phase: 'failed', failure: 'Error: npm install exited with 1' });

    expect(body).toMatch(/<h1[^>]*>could not start<\/h1>/);
    expect(body).toContain('npm install exited with 1');
    expect(body).toContain('href="/app"');
  });

  it('offers to give access when GitHub refused the repo', () => {
    const body = status({ phase: 'failed', refused: { error: 'no access to acme/site', installUrl: 'https://github.com/apps/feega/installations/new' } });

    expect(body).toContain('no access to acme/site');
    expect(body).toContain('href="https://github.com/apps/feega/installations/new"');
  });

  it('shows the output of a dev server that stopped', () => {
    const body = status({ phase: 'exited', exit: { code: 1, tail: 'EADDRINUSE' } });

    expect(body).toMatch(/<h1[^>]*>dev server stopped<\/h1>/);
    expect(body).toContain('EADDRINUSE');
    expect(body).toContain('exit 1');
  });

  it('explains an out of memory crash with the ways out, in the Feega look', () => {
    const body = status({ phase: 'crashed', crash: 'explain' });

    expect(body).toMatch(/<h1[^>]*>this browser ran out of memory<\/h1>/);
    expect(body).toMatch(/open on your computer/i);
    expect(body).toMatch(/share a live link/i);
    expect(body).toMatch(/try again/i);
    expect(body).toContain('href="/app"');
  });

  it('offers no retry after the final crash', () => {
    expect(status({ phase: 'crashed', crash: 'explain-final' })).not.toMatch(/try again/i);
  });
});

describe('the boot status for a problem fed by any runtime', () => {
  const problem = (extra: Record<string, unknown> = {}) => ({ title: 'Cannot open', cause: 'Connect GitHub to open this project', action: null, ...extra });

  it('shows the cause under the title with a way back', () => {
    const body = status({ problem: problem() });

    expect(body).toContain('data-testid="boot-problem"');
    expect(body).toMatch(/<h1[^>]*>cannot open<\/h1>/);
    expect(body).toContain('Connect GitHub to open this project');
    expect(body).toContain('href="/app"');
  });

  it('shows the error id when the server gave one', () => {
    expect(status({ problem: problem({ errorId: 'a1b2c3d4e5f60718' }) })).toContain('a1b2c3d4e5f60718');
  });

  it('offers a link action as the primary pill', () => {
    const body = status({ problem: problem({ action: { kind: 'link', label: 'Connect GitHub', href: '/api/cloud/github?next=%2Fapp%2Fx' } }) });

    expect(body).toContain('href="/api/cloud/github?next=%2Fapp%2Fx"');
    expect(body).toContain('Connect GitHub');
  });

  it('offers a retry button, disabled while it waits', () => {
    const body = status({ problem: problem({ action: { kind: 'retry', label: 'Retry in 2 s', disabled: true } }) });

    expect(body).toContain('Retry in 2 s');
    expect(body).toMatch(/<button[^>]*disabled/);
  });

  it('offers nothing to press when there is no action', () => {
    expect(status({ problem: problem() })).not.toMatch(/<button/);
  });

  it('shows how long the current step has taken on the loader', () => {
    expect(status()).toMatch(/data-testid="boot-elapsed"[^>]*>0 s</);
  });

  it('lists the apps to choose from, each with its framework icon', () => {
    const problem = { title: 'Choose an app', cause: 'This repository holds 2 apps.', action: null, choices: [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }] };
    const body = status({ problem });

    expect(body).toContain('data-testid="app-choice"');
    expect(body).toContain('apps/web');
    expect(body).toContain('apps/docs');
    expect(body).toMatch(/<svg[^>]*><path d="/);
  });
});
