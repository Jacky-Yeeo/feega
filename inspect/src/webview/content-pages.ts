import type { PageRow } from './pages';
import { pageTitle } from './page-title';

export type PageEntry = { route: string; title: string; current: boolean; open: string | null };

type Listed = Pick<PageRow, 'route' | 'dynamic' | 'current'> & { examples: { path: string }[] };

const PAGE_PATH = /^\/[^#?.]*(\.html)?$/;

export function pageEntries(rows: Listed[], linked: string[], here: string): PageEntry[] {
  const known = new Set(rows.map((r) => r.route));
  const extra = [...new Set(linked)].filter((path) => PAGE_PATH.test(path) && !known.has(path));
  const listed = rows.map((r) => ({ route: r.route, title: pageTitle(r.route), current: r.current, open: r.dynamic ? (r.examples[0]?.path ?? null) : r.route }));

  return [...listed, ...extra.map((route) => ({ route, title: pageTitle(route), current: route === here, open: route }))];
}
