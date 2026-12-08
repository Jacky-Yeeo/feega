import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { Stamp } from './dev-proxy';

export type SourceFile = { path: string; text: string };

type Place = { path: string; line: number; col: number };

type Found = { name: string; start: number; nameEnd: number; attrs: string; text: string };

const SOURCE_ATTR = 'data-feega-src';
const GUESS_ATTR = 'data-feega-guess';
const SOURCE_EXTENSIONS = new Set(['.html', '.htm', '.ejs', '.hbs', '.handlebars', '.njk', '.liquid', '.twig', '.erb', '.php', '.mustache', '.js', '.mjs', '.cjs', '.ts', '.jsx', '.tsx', '.vue', '.svelte', '.astro']);
const SKIPPED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt', '.svelte-kit', '.output', '.feega', '.cache']);
const UNMATCHED_TAGS = new Set(['html', 'head', 'meta', 'link', 'title', 'base', 'script', 'style', 'body']);
const MAX_FILES = 500;
const MAX_BYTES = 200_000;
const MAX_DEPTH = 6;
const INDEX_TTL_MS = 1500;
const OPENING_TAG = /<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|\{[^}]*\}|[^<>"'{}])*)>/g;
const RAW_BLOCK = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const NOT_LITERAL = /[{}]/;

const flat = (text: string) => text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity]).replace(/\s+/g, ' ').trim();

const attrOf = (attrs: string, names: string[]): string | null => {
  const found = new RegExp(`(?:^|\\s)(?:${names.join('|')})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);

  return found ? flat(found[1] ?? found[2]) : null;
};

function keyOf({ name, attrs, text }: Found): string | null {
  const id = attrOf(attrs, ['id']);
  const cls = attrOf(attrs, ['class', 'className']);
  if (text && !NOT_LITERAL.test(text)) {
    return `${name}|text|${text}`;
  }

  return id ? `${name}|id|${id}` : cls ? `${name}|class|${cls}` : null;
}

function foundIn(code: string): Found[] {
  return [...code.matchAll(OPENING_TAG)]
    .filter((m) => !UNMATCHED_TAGS.has(m[1].toLowerCase()))
    .map((m) => ({ name: m[1].toLowerCase(), start: m.index!, nameEnd: m.index! + 1 + m[1].length, attrs: m[2], text: flat(/^[^<]*/.exec(code.slice(m.index! + m[0].length))![0]) }));
}

const placeOf = (code: string, path: string, offset: number): Place => {
  const before = code.slice(0, offset);

  return { path, line: before.split('\n').length, col: offset - before.lastIndexOf('\n') };
};

function indexOf(sources: SourceFile[]): Map<string, Place[]> {
  const index = new Map<string, Place[]>();
  for (const { path, text } of sources) {
    for (const tag of foundIn(text)) {
      const key = keyOf(tag);
      if (key) {
        index.set(key, [...(index.get(key) ?? []), placeOf(text, path, tag.start)]);
      }
    }
  }

  return index;
}

const masked = (html: string) => html.replace(RAW_BLOCK, (block) => ' '.repeat(block.length));

const withInserts = (html: string, inserts: { at: number; add: string }[]) => inserts.reduceRight((page, { at, add }) => page.slice(0, at) + add + page.slice(at), html);

export function stampFile(html: string, path: string): string {
  const seen = masked(html);

  return withInserts(html, foundIn(seen).map((tag) => ({ at: tag.nameEnd, add: ` ${SOURCE_ATTR}="${path}:${placeOf(html, path, tag.start).line}:${placeOf(html, path, tag.start).col}"` })));
}

function stamped(html: string, index: Map<string, Place[]>): string {
  if (html.includes(SOURCE_ATTR)) {
    return html;
  }
  const inserts = foundIn(masked(html)).flatMap((tag) => {
    const key = keyOf(tag);
    const places = key ? (index.get(key) ?? []) : [];

    return places.length === 1 ? [{ at: tag.nameEnd, add: ` ${SOURCE_ATTR}="${places[0].path}:${places[0].line}:${places[0].col}" ${GUESS_ATTR}` }] : [];
  });

  return withInserts(html, inserts);
}

export const mapByText = (html: string, sources: SourceFile[]): string => stamped(html, indexOf(sources));

async function walk(root: string, dir: string, depth: number, found: string[]): Promise<void> {
  if (depth > MAX_DEPTH || found.length >= MAX_FILES) {
    return;
  }
  for (const entry of await readdir(join(root, dir), { withFileTypes: true }).catch(() => [])) {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory() && !SKIPPED_DIRS.has(entry.name)) {
      await walk(root, path, depth + 1, found);
    }
    if (entry.isFile() && SOURCE_EXTENSIONS.has(extname(entry.name)) && found.length < MAX_FILES) {
      found.push(path);
    }
  }
}

export async function repoSources(root: string): Promise<SourceFile[]> {
  const paths: string[] = [];
  await walk(root, '', 0, paths);
  const read = await Promise.all(paths.map(async (path) => ({ path, text: await readFile(join(root, path), 'utf8').catch(() => '') })));

  return read.filter(({ text }) => text.length > 0 && text.length <= MAX_BYTES);
}

export function textStamp(root: string): Stamp {
  let cached: { at: number; index: Map<string, Place[]> } | null = null;

  return async (html) => {
    if (html.includes(SOURCE_ATTR)) {
      return html;
    }
    if (!cached || Date.now() - cached.at > INDEX_TTL_MS) {
      cached = { at: Date.now(), index: indexOf(await repoSources(root)) };
    }

    return stamped(html, cached.index);
  };
}
