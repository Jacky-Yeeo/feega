import { describe, expect, it } from 'vitest';
import { SCAN_DEPTH, answersAsApi, apiMessage, apiOf, blockerAt, manifestOf, missingAt, type Folder } from './diagnosis';

const FRAMEWORKS_DOCS = 'https://docs.feega.app/frameworks/supported-frameworks/';

const folder = (files: Record<string, string>): Folder => ({
  read: async (name) => files[name] ?? null,
  names: async () => Object.keys(files)
});

const manifest = (body: object) => JSON.stringify(body);

describe('a package.json that is not valid JSON', () => {
  it('says the line and the reason, and how to go on', async () => {
    const text = '{\n  "name": "broken",\n  "scripts": { "dev": "vite", }\n}';

    expect(await blockerAt(folder({ 'package.json': text }))).toMatch(/^package\.json is not valid JSON \(line 3: [^()]+\)\. Fix it, then run npx feega again\.$/);
  });

  it('counts the last line when the file ends too early', () => {
    expect(manifestOf('{\n  "name": "broken"')).toMatchObject({ ok: false, line: 2 });
  });

  it('is not hidden by dependencies it also names', async () => {
    const text = '{ "dependencies": { "express": "4" }, }';

    expect(await blockerAt(folder({ 'package.json': text }))).toContain('package.json is not valid JSON (line 1');
  });
});

describe('a backend without a web page', () => {
  it.each([
    ['express', 'express'],
    ['fastify', 'fastify'],
    ['koa', 'koa'],
    ['hono', 'hono'],
    ['@nestjs/core', 'nest']
  ])('%s alone is an API: %s', (dep, label) => {
    expect(apiOf([dep])).toBe(label);
  });

  it('the message names it and sends the user to the frontend folder', async () => {
    const text = manifest({ scripts: { start: 'node server.js' }, dependencies: { express: '^4.19.0' } });

    expect(await blockerAt(folder({ 'package.json': text }))).toBe('This looks like an API (express). Feega edits web UIs. Run it in your frontend folder.');
  });

  it.each(['react', 'vue', 'svelte', 'next', 'nuxt', 'astro', 'vite', '@sveltejs/kit', 'solid-js', '@angular/core'])('with %s it is a web app, not an API', (frontend) => {
    expect(apiOf(['express', frontend])).toBeNull();
  });

  it('a project with no backend is not one', () => {
    expect(apiOf(['lodash'])).toBeNull();
  });

  it('a server that answers JSON is an API even when its dependencies do not say so', () => {
    expect(apiMessage('it answers JSON, not a page')).toBe('This looks like an API (it answers JSON, not a page). Feega edits web UIs. Run it in your frontend folder.');
  });

  it.each([
    [200, 'application/json; charset=utf-8', true],
    [404, 'application/json', true],
    [200, 'text/plain; charset=utf-8', true],
    [200, 'text/html; charset=utf-8', false],
    [404, 'text/html', false],
    [404, 'text/plain', false],
    [500, 'application/json', false],
    [200, '', false]
  ])('status %s with %s answers as an API: %s', (status, type, api) => {
    expect(answersAsApi(status, type)).toBe(api);
  });
});

describe('a folder that is not a web project', () => {
  it.each([['requirements.txt'], ['pyproject.toml'], ['manage.py']])('%s is a Python project', async (file) => {
    expect(await missingAt(folder({ [file]: '' }))).toBe(`Found a Python project. Feega edits web UIs built with React, Next.js, Vue, SvelteKit, Nuxt, Astro, Vite. Run it in your frontend folder.\nSupported frameworks: ${FRAMEWORKS_DOCS}`);
  });

  it('a repo or a docs folder with nothing says how far it looked and what to run', async () => {
    expect(await missingAt(folder({ 'README.md': '', docs: '' }))).toBe(`Looked here and ${SCAN_DEPTH} levels down, found no web app. Run: npx feega <app-folder>\nSupported frameworks: ${FRAMEWORKS_DOCS}`);
  });

  it('an empty folder says the same', async () => {
    expect(await missingAt(folder({}))).toContain('found no web app');
  });

  it('Python wins over a stray index.html', async () => {
    expect(await missingAt(folder({ 'manage.py': '', 'index.html': '' }))).toContain('Python project');
  });
});

describe('what blocks and what is missing', () => {
  it('a healthy web project blocks nothing', async () => {
    const text = manifest({ scripts: { dev: 'vite' }, devDependencies: { vite: '5' } });

    expect(await blockerAt(folder({ 'package.json': text }))).toBeNull();
  });

  it('a folder with no package.json blocks nothing', async () => {
    expect(await blockerAt(folder({ 'requirements.txt': '' }))).toBeNull();
  });
});
