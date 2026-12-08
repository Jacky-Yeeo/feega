import { isTextBearing } from '@feega/site-text/kinds';

type Rule = { pattern: RegExp; route: (match: RegExpMatchArray) => string };

const MAX_ROUTES = 200;
const DYNAMIC = /\[|\]/;
const GROUP = /\/\([^/)]+\)/g;
const PAGE_FILE = '(?:tsx|jsx|js|ts)';

const clean = (path: string): string => {
  const route = `/${path}`.replace(GROUP, '').replace(/\/+$/, '').replace(/\/index$/, '');

  return route || '/';
};

const RULES: Rule[] = [
  { pattern: /^(?:src\/)?routes\/(.*?)\+page\.svelte$/, route: (m) => clean(m[1]) },
  { pattern: new RegExp(`^(?:src/)?app/(.*?)page\\.${PAGE_FILE}$`), route: (m) => clean(m[1]) },
  { pattern: new RegExp(`^(?:src/)?pages/(?!api/|_)(.*)\\.${PAGE_FILE}$`), route: (m) => clean(m[1]) },
  { pattern: /^(?:src\/)?pages\/(.*)\.(?:astro|md|mdx|html)$/, route: (m) => clean(m[1]) },
  { pattern: /^(?:public\/)?(.*index)\.html$/, route: (m) => clean(m[1]) },
  { pattern: /^(?:public\/)?([^/]+\.html)$/, route: (m) => clean(m[1]) }
];

const byRoute = (a: string, b: string) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b));

export function routeOfPath(path: string): string | null {
  const rule = isTextBearing(path) ? RULES.find(({ pattern }) => pattern.test(path)) : undefined;
  const route = rule && rule.route(path.match(rule.pattern)!);

  return route && !DYNAMIC.test(route) ? route : null;
}

export const routesOf = (paths: string[]): string[] => mergedRoutes(paths.map(routeOfPath).filter((route): route is string => route !== null));

export function sitemapRoutes(xml: string, origin: string): string[] {
  const found = new Set<string>();
  for (const [, loc] of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    try {
      const url = new URL(loc);
      if (url.origin === origin) {
        found.add(url.pathname.replace(/\/+$/, '') || '/');
      }
    } catch {
      continue;
    }
  }

  return [...found].slice(0, MAX_ROUTES);
}

export function mergedRoutes(...lists: string[][]): string[] {
  return [...new Set(lists.flat())].sort(byRoute).slice(0, MAX_ROUTES);
}
