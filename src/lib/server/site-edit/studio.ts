import { fieldsOf, type Field } from '@feega/site-text/fields';
import { snapshotOf } from '@feega/site-text/service';
import { segmentsOf } from '@feega/site-text/segments';
import { isTextBearing } from '@feega/site-text/kinds';
import { githubRepoPort, underRoot, withinRoot, type SiteHub } from './repo-port';
import { fetchLive, Want, type Fetch, type HostPolicy } from './live-page';
import { mergedRoutes, routeOfPath, routesOf, sitemapRoutes } from '@feega/site-text/routes';
import type { Site } from './sites';

export enum Preview {
  Live = 'live',
  Unavailable = 'unavailable'
}

export type Pages = { ok: true; pages: string[] };

export type PageFields = { ok: true; route: string; preview: Preview; fields: Field[] };

export async function pagesOf(hub: SiteHub, site: Site, policy: HostPolicy, send?: Fetch): Promise<Pages> {
  const head = await hub.headOf(site.repo, site.branch);
  const paths = (await hub.treeAt(site.repo, head)).map((entry) => entry.path).filter((path) => underRoot(site.root, path) && isTextBearing(path)).map((path) => withinRoot(site.root, path));
  const sitemap = await fetchSitemap(site.origin, policy, send);

  return { ok: true, pages: mergedRoutes(routesOf(paths), sitemap) };
}

async function fetchSitemap(origin: string, policy: HostPolicy, send?: Fetch): Promise<string[]> {
  const live = await fetchLive(origin, '/sitemap.xml', policy, send, Want.Xml);

  return live.ok ? sitemapRoutes(live.html, origin) : [];
}

export async function pageFields(hub: SiteHub, site: Site, route: string, texts: string[]): Promise<PageFields> {
  const { files } = await snapshotOf(githubRepoPort(hub, site));
  if (texts.length > 0) {
    return { ok: true, route, preview: Preview.Live, fields: fieldsOf(texts, files) };
  }
  const own = files.filter((file) => routeOfPath(withinRoot(site.root, file.path)) === route);
  const fallback = own.flatMap((file) => segmentsOf(file.path, file.text).map((segment) => segment.text));

  return { ok: true, route, preview: Preview.Unavailable, fields: fieldsOf(fallback, files) };
}
