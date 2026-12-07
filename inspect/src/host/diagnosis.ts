export const SCAN_DEPTH = 3;

const MANIFEST = 'package.json';
const FRAMEWORKS_DOCS = 'https://docs.feega.app/frameworks/supported-frameworks/';
const SUPPORTED = 'React, Next.js, Vue, SvelteKit, Nuxt, Astro, Vite';
const HTTP_OK_FROM = 200;
const HTTP_OK_BELOW = 300;
const HTTP_SERVER_ERROR = 500;
const POSITION = /\s+in JSON at position (\d+).*$/;
const PARSER_PREFIX = /^JSON\.parse: /;

export const ANSWERS_JSON = 'it answers JSON, not a page';

const BACKENDS: Record<string, string> = { express: 'express', fastify: 'fastify', koa: 'koa', hono: 'hono', '@nestjs/core': 'nest' };

const FRONTENDS = new Set(['react', 'react-dom', 'vue', 'svelte', 'solid-js', 'preact', 'lit', 'next', 'nuxt', 'astro', 'vite', 'gatsby', 'react-scripts', '@sveltejs/kit', '@angular/core', '@react-router/dev', '@remix-run/dev']);

const PYTHON_FILES = ['requirements.txt', 'pyproject.toml', 'manage.py'];

export type ManifestRead = { ok: true; deps: string[] } | { ok: false; line: number; reason: string };

export type Folder = { read: (name: string) => Promise<string | null>; names: () => Promise<string[]> };

enum Stage {
  Blocks = 'blocks',
  Missing = 'missing'
}

type Facts = { manifest: ManifestRead | null; names: ReadonlySet<string>; api: string | null };

type Row = { stage: Stage; applies: (facts: Facts) => boolean; message: (facts: Facts) => string };

export function manifestOf(text: string): ManifestRead {
  try {
    const { dependencies, devDependencies } = JSON.parse(text) as { dependencies?: object; devDependencies?: object };

    return { ok: true, deps: Object.keys({ ...dependencies, ...devDependencies }) };
  } catch (error) {
    const message = (error as Error).message;
    const offset = Number(message.match(POSITION)?.[1] ?? text.length);

    return { ok: false, line: text.slice(0, offset).split('\n').length, reason: message.replace(POSITION, '').replace(PARSER_PREFIX, '') };
  }
}

export function apiOf(deps: string[]): string | null {
  if (deps.some((dep) => FRONTENDS.has(dep))) {
    return null;
  }

  const backend = deps.find((dep) => BACKENDS[dep]);

  return backend ? BACKENDS[backend] : null;
}

export function answersAsApi(status: number, contentType: string): boolean {
  if (!contentType || contentType.includes('html') || status >= HTTP_SERVER_ERROR) {
    return false;
  }

  return contentType.includes('json') || (status >= HTTP_OK_FROM && status < HTTP_OK_BELOW);
}

const withDocs = (message: string) => `${message}\nSupported frameworks: ${FRAMEWORKS_DOCS}`;

export const apiMessage = (what: string) => `This looks like an API (${what}). Feega edits web UIs. Run it in your frontend folder.`;

const ROWS: Row[] = [
  {
    stage: Stage.Blocks,
    applies: ({ manifest }) => manifest?.ok === false,
    message: ({ manifest }) => {
      const { line, reason } = manifest as Extract<ManifestRead, { ok: false }>;

      return `package.json is not valid JSON (line ${line}: ${reason}). Fix it, then run npx feega again.`;
    }
  },
  { stage: Stage.Blocks, applies: ({ api }) => api !== null, message: ({ api }) => apiMessage(api!) },
  { stage: Stage.Missing, applies: ({ names }) => PYTHON_FILES.some((file) => names.has(file)), message: () => withDocs(`Found a Python project. Feega edits web UIs built with ${SUPPORTED}. Run it in your frontend folder.`) },
  { stage: Stage.Missing, applies: () => true, message: () => withDocs(`Looked here and ${SCAN_DEPTH} levels down, found no web app. Run: npx feega <app-folder>`) }
];

async function factsIn(folder: Folder): Promise<Facts> {
  const text = await folder.read(MANIFEST);
  const manifest = text === null ? null : manifestOf(text);

  return { manifest, names: new Set(await folder.names()), api: manifest?.ok ? apiOf(manifest.deps) : null };
}

const rowOf = (facts: Facts, stage: Stage) => ROWS.find((row) => row.stage === stage && row.applies(facts));

export async function blockerAt(folder: Folder): Promise<string | null> {
  const facts = await factsIn(folder);

  return rowOf(facts, Stage.Blocks)?.message(facts) ?? null;
}

export async function missingAt(folder: Folder): Promise<string> {
  const facts = await factsIn(folder);

  return rowOf(facts, Stage.Missing)!.message(facts);
}
