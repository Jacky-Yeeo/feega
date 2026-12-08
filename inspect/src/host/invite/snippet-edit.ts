import { snippetOf } from '../../../../src/lib/studio/snippet';
import { exists, type Files } from './files';

export enum Framework {
  Next = 'next',
  Astro = 'astro',
  SvelteKit = 'sveltekit',
  Html = 'html'
}

export type Edit = { path: string; content: string };

export type SnippetPlan = { edits: Edit[]; problems: string[] };

const BODY_END = '</body>';
const SCRIPT_NAME = 'feega-site.js';
const LAYOUT_NAME = /layout|base/i;

type Finder = (files: Files) => Promise<string[]>;

const firstOf = (candidates: string[]): Finder => async (files) => {
  for (const path of candidates) {
    if (await exists(files, path)) {
      return [path];
    }
  }

  return [];
};

const layoutsIn = (dir: string, extension: string, fallback: string[]): Finder => async (files) => {
  const names = (await files.list(dir)).filter((name) => name.endsWith(extension)).sort((a, b) => Number(LAYOUT_NAME.test(b)) - Number(LAYOUT_NAME.test(a)) || a.localeCompare(b));
  for (const name of names) {
    if ((await files.read(`${dir}/${name}`))?.includes(BODY_END)) {
      return [`${dir}/${name}`];
    }
  }

  return firstOf(fallback)(files);
};

const topPages: Finder = async (files) => {
  const root = (await exists(files, 'index.html')) ? '' : (await exists(files, 'public/index.html')) ? 'public' : null;
  if (root === null) {
    return [];
  }
  const names = (await files.list(root)).filter((name) => name.endsWith('.html')).sort();

  return names.map((name) => (root ? `${root}/${name}` : name));
};

export const PAGE_FINDERS: Record<Framework, Finder> = {
  [Framework.Next]: firstOf(['src/app/layout.tsx', 'app/layout.tsx', 'src/app/layout.jsx', 'app/layout.jsx', 'src/app/layout.js', 'app/layout.js']),
  [Framework.Astro]: layoutsIn('src/layouts', '.astro', ['src/pages/index.astro']),
  [Framework.SvelteKit]: firstOf(['src/app.html']),
  [Framework.Html]: topPages
};

export async function planSnippet(files: Files, framework: Framework, feega: string): Promise<SnippetPlan> {
  const snippet = snippetOf(feega);
  const paths = await PAGE_FINDERS[framework](files);
  const edits: Edit[] = [];
  let placed = false;

  for (const path of paths) {
    const text = (await files.read(path)) ?? '';
    if (text.includes(SCRIPT_NAME)) {
      placed = true;
      continue;
    }
    if (text.includes(BODY_END)) {
      edits.push({ path, content: text.replace(BODY_END, `${snippet}${BODY_END}`) });
      placed = true;
    }
  }

  return { edits, problems: placed ? [] : [`Add this before the closing body tag of every page: ${snippet}`] };
}
