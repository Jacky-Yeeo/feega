export enum SegmentKind {
  Markup = 'markup',
  Quoted = 'quoted',
  Json = 'json',
  Markdown = 'markdown',
  YamlQuoted = 'yaml-quoted',
  YamlPlain = 'yaml-plain'
}

export enum Extraction {
  MarkupOnly = 'markup-only',
  MarkupAndStrings = 'markup-and-strings',
  JsonOnly = 'json-only',
  YamlOnly = 'yaml-only',
  MarkdownOnly = 'markdown-only'
}

export const EXTRACTION_OF: Record<string, Extraction> = {
  '.html': Extraction.MarkupOnly,
  '.htm': Extraction.MarkupOnly,
  '.jsx': Extraction.MarkupAndStrings,
  '.tsx': Extraction.MarkupAndStrings,
  '.js': Extraction.MarkupAndStrings,
  '.ts': Extraction.MarkupAndStrings,
  '.mjs': Extraction.MarkupAndStrings,
  '.svelte': Extraction.MarkupAndStrings,
  '.vue': Extraction.MarkupAndStrings,
  '.astro': Extraction.MarkupAndStrings,
  '.json': Extraction.JsonOnly,
  '.yml': Extraction.YamlOnly,
  '.yaml': Extraction.YamlOnly,
  '.md': Extraction.MarkdownOnly,
  '.mdx': Extraction.MarkdownOnly
};

export const extensionOf = (path: string): string => {
  const dot = path.lastIndexOf('.');

  return dot < 0 ? '' : path.slice(dot).toLowerCase();
};

export const extractionOf = (path: string): Extraction | null => EXTRACTION_OF[extensionOf(path)] ?? null;

export const MAX_FILES = 800;
export const MAX_FILE_BYTES = 200_000;
const SKIPPED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt', '.svelte-kit', '.output', '.cache', '.astro', '.vercel', 'e2e', 'test', 'tests', '__tests__', 'scripts']);
const SKIPPED_FILES = new Set(['package.json', 'package-lock.json', 'tsconfig.json', 'composer.json', 'manifest.json', 'vercel.json']);

export function isTextBearing(path: string): boolean {
  const parts = path.split('/');

  return extractionOf(path) !== null && !parts.slice(0, -1).some((dir) => SKIPPED_DIRS.has(dir)) && !SKIPPED_FILES.has(parts[parts.length - 1]) && !/\.min\.|\.d\.ts$|\.(?:test|spec)\./.test(path);
}
