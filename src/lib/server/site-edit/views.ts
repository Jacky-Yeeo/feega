import { Audience, FileFormat, ROW_PAGE, Shape, SourceKind, ViewMode, type DataResult, type DataSummary, type Row, type SourceSpec, type ViewSpec } from '../../../../inspect/src/host/data/data-model';
import type { Env } from '../../../../inspect/src/host/data/env-file';
import { at, rowsOf } from '../../../../inspect/src/host/data/json-rows';
import { exportedLiteral } from '../../../../inspect/src/host/data/literal';
import { pinnedPg, realPg, type PgPort } from '../../../../inspect/src/host/data/pg-port';
import { csvRows, markdownRow } from '../../../../inspect/src/host/data/source-files';
import type { HttpPort } from '../../../../inspect/src/host/data/source-http';
import { readSource } from '../../../../inspect/src/host/data/sources';
import { parseView } from '../../../../inspect/src/host/data/view-spec';
import { cellOf } from '../../../../inspect/src/host/data/cells';
import { HostPolicy, policyOf, publicAddress, type Fetch, type Lookup } from './live-page';
import { pinnedFetch } from './pinned-fetch';
import type { SiteHub } from './repo-port';
import type { Site } from './sites';

export { Audience };

export const VIEWS_DIR = '.feega/views/';
export const ASK_DEVELOPER = "Ask your developer to publish this view's keys";
const VIEW_FILE = /^\.feega\/views\/([A-Za-z0-9][\w.-]*)\.json$/;
const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
const MIN_SCRUBBED_CHARS = 6;
const MASK = '***';
const HTTP_TIMEOUT_MS = 10_000;
const HTTP_MAX_BYTES = 5 * 1024 * 1024;
const GENERIC_FAILURE = 'This view could not be read';
const SAFE_PATH = /^(?!\/)(?!.*(^|\/)\.\.(\/|$))[^\0]+$/;

export type Loaded = { id: string; spec: ViewSpec } | { id: string; problem: string };


export function envNamesOf(spec: ViewSpec): string[] {
  const source: SourceSpec = spec.source;
  if (source.kind === SourceKind.Postgres) {
    return [source.urlEnv];
  }
  if (source.kind !== SourceKind.Http) {
    return [];
  }
  const text = [source.url, ...Object.values(source.headers)].join('\n');

  return [...new Set([...text.matchAll(PLACEHOLDER)].map((match) => match[1]))];
}

export async function loadViews(hub: SiteHub, site: Site): Promise<Loaded[]> {
  const head = await hub.headOf(site.repo, site.branch);
  const entries = (await hub.treeAt(site.repo, head)).filter((entry) => VIEW_FILE.test(entry.path));

  return Promise.all(
    entries.map(async (entry) => {
      const id = VIEW_FILE.exec(entry.path)![1];
      const parsed = parseView(await hub.blobText(site.repo, entry.sha));

      return parsed.ok ? { id, spec: parsed.view } : { id, problem: parsed.problem };
    })
  );
}

const visible = (loaded: Loaded, audience: Audience): loaded is { id: string; spec: ViewSpec } => 'spec' in loaded && (audience === Audience.Agency || loaded.spec.audience === Audience.Client);

export function summariesOf(loaded: Loaded[], audience: Audience): DataSummary[] {
  return loaded
    .filter((one) => (audience === Audience.Agency && 'problem' in one) || visible(one, audience))
    .map((one) => ('spec' in one ? { id: one.id, title: one.spec.title, description: one.spec.description, shape: one.spec.show.shape, source: one.spec.source.kind, mode: ViewMode.Read, audience: one.spec.audience } : { id: one.id, title: one.id, description: '', shape: Shape.Table, source: SourceKind.Files, mode: ViewMode.Read, audience: Audience.Agency, problem: one.problem }));
}

export function envFrom(values: Record<string, string>): Env {
  const value = (name: string) => {
    const found = values[name];
    if (!found) {
      throw new Error(`Missing env var ${name}`);
    }

    return found;
  };
  const secrets = Object.values(values).filter((one) => one.length >= MIN_SCRUBBED_CHARS);

  return { value, fill: (text) => text.replace(PLACEHOLDER, (_, name: string) => value(name)), scrub: (text) => secrets.reduce((out, secret) => out.split(secret).join(MASK), text) };
}

const UNREACHABLE = 'This address is not reachable from Feega';

type Guard = { policy: () => HostPolicy; resolve?: Lookup };

async function pinOf(host: string, { policy, resolve }: Guard): Promise<string | undefined> {
  if (policy() === HostPolicy.AnyHost) {
    return undefined;
  }
  const address = await publicAddress(host, resolve);
  if (!address) {
    throw new Error(UNREACHABLE);
  }

  return address;
}

export const guardedHttpWith = (guard: Guard & { send: Fetch }): HttpPort => async (url, headers) => {
  const target = new URL(url);
  if (!/^https?:$/.test(target.protocol)) {
    throw new Error(UNREACHABLE);
  }
  const pin = await pinOf(target.host, guard);
  const response = await guard.send(target, { pin, headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(HTTP_TIMEOUT_MS), redirect: 'manual' });

  return { status: response.status, text: (await response.text()).slice(0, HTTP_MAX_BYTES) };
};

export const guardedPgWith = (guard: Guard & { connect: (address: string) => PgPort }): PgPort => ({
  async run(url, sql, params, mode) {
    const host = URL.canParse(url) ? new URL(url).host : '';
    if (!host) {
      throw new Error(UNREACHABLE);
    }
    const pin = await pinOf(host, guard);

    return (pin ? guard.connect(pin) : realPg).run(url, sql, params, mode);
  }
});

const envPolicy = () => policyOf(process.env);

export const guardedHttp = guardedHttpWith({ policy: envPolicy, send: pinnedFetch });

export const guardedPg = guardedPgWith({ policy: envPolicy, connect: pinnedPg });

async function repoRows(spec: Extract<SourceSpec, { kind: SourceKind.Files }>, hub: SiteHub, site: Site): Promise<Row[]> {
  if (!SAFE_PATH.test(spec.path)) {
    throw new Error('This file is outside the repository');
  }
  const path = spec.path.replace(/^\.\//, '');
  const head = await hub.headOf(site.repo, site.branch);
  const entry = (await hub.treeAt(site.repo, head)).find((one) => one.path === path);
  if (!entry) {
    throw new Error(`No such file: ${path}`);
  }
  const text = await hub.blobText(site.repo, entry.sha);
  const rows = spec.format === FileFormat.Json ? rowsOf(at(JSON.parse(text), spec.at)) : spec.format === FileFormat.Csv ? csvRows(text) : spec.format === FileFormat.Markdown ? [markdownRow(text)] : rowsOf(exportedLiteral(text, spec.at));

  return rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, one]) => [key, cellOf(one)])));
}

export type RunDeps = { hub: SiteHub; site: Site; values: Record<string, string>; audience: Audience; pg?: PgPort; http?: HttpPort };

const blank = (id: string, error: string): DataResult => ({ id, title: id, description: '', shape: Shape.Table, show: { shape: Shape.Table }, mode: ViewMode.Read, audience: Audience.Client, source: SourceKind.Files, rows: [], total: 0, at: Date.now(), error });

export async function runView(loaded: Loaded[], id: string, { hub, site, values, audience, pg = guardedPg, http = guardedHttp }: RunDeps): Promise<DataResult> {
  const found = loaded.find((one) => one.id === id);
  if (!found || !visible(found, audience)) {
    return blank(id, `No view named "${id}"`);
  }
  const { spec } = found;
  const missing = envNamesOf(spec).filter((name) => !values[name]);
  const base = { id, title: spec.title, description: spec.description, shape: spec.show.shape, show: spec.show, mode: ViewMode.Read, audience: spec.audience, source: spec.source.kind, at: Date.now() };
  if (missing.length > 0) {
    return { ...base, rows: [], total: 0, error: audience === Audience.Agency ? `${ASK_DEVELOPER}: ${missing.join(', ')}` : ASK_DEVELOPER };
  }
  const env = envFrom(values);
  try {
    const rows = spec.source.kind === SourceKind.Files ? await repoRows(spec.source, hub, site) : await readSource(spec.source, { root: '', fence: '', env, pg, http, appUrl: null });

    return { ...base, rows: rows.slice(0, ROW_PAGE), total: rows.length };
  } catch (error) {
    return { ...base, rows: [], total: 0, error: audience === Audience.Agency ? env.scrub((error as Error).message) : GENERIC_FAILURE };
  }
}
