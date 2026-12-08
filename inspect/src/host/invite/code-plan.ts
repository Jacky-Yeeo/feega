import type { Files } from './files';
import { planHeader, type HeaderTarget } from './header-edit';
import { Framework, planSnippet, type Edit } from './snippet-edit';

export { Framework } from './snippet-edit';
export { HeaderTarget } from './header-edit';

export type CodePlan = { framework: Framework | null; headers: HeaderTarget | null; edits: Edit[]; problems: string[] };

type Rule = { framework: Framework; matches: (files: Files) => Promise<boolean> };

const DEPENDENCY_KEYS = ['dependencies', 'devDependencies'] as const;

async function depends(files: Files, name: string): Promise<boolean> {
  try {
    const pkg = JSON.parse((await files.read('package.json')) ?? '{}') as Record<string, Record<string, string> | undefined>;

    return DEPENDENCY_KEYS.some((key) => Boolean(pkg[key]?.[name]));
  } catch {
    return false;
  }
}

const RULES: Rule[] = [
  { framework: Framework.Next, matches: (files) => depends(files, 'next') },
  { framework: Framework.Astro, matches: (files) => depends(files, 'astro') },
  { framework: Framework.SvelteKit, matches: (files) => depends(files, '@sveltejs/kit') },
  { framework: Framework.Html, matches: async (files) => (await files.read('index.html')) !== null || (await files.read('public/index.html')) !== null }
];

const UNKNOWN = 'Feega could not tell which framework this project uses. Add the script and the frame-ancestors header by hand';

export async function frameworkOf(files: Files): Promise<Framework | null> {
  for (const rule of RULES) {
    if (await rule.matches(files)) {
      return rule.framework;
    }
  }

  return null;
}

export async function planCode(files: Files, feega: string): Promise<CodePlan> {
  const framework = await frameworkOf(files);
  if (!framework) {
    return { framework: null, headers: null, edits: [], problems: [UNKNOWN] };
  }
  const snippet = await planSnippet(files, framework, feega);
  const header = await planHeader(files, framework, feega);

  return { framework, headers: header.target, edits: [...snippet.edits, ...header.plan.edits], problems: [...snippet.problems, ...header.plan.problems] };
}
