import { FileFormat, SourceKind, type Row, type SourceSpec, type WriteSpec } from './data-model';
import type { Env } from './env-file';
import type { PgPort } from './pg-port';
import { readFiles } from './source-files';
import { readHttp, type HttpPort } from './source-http';
import { readPostgres, writePostgres, type Change } from './source-postgres';

export type SourceDeps = { root: string; fence: string; env: Env; pg: PgPort; http: HttpPort; appUrl: string | null };

type Raw = Record<string, unknown>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; problem: string };

type SourceRule<K extends SourceKind> = {
  parse: (raw: Raw) => Parsed<Extract<SourceSpec, { kind: K }>>;
  read: (spec: Extract<SourceSpec, { kind: K }>, deps: SourceDeps) => Promise<Row[]>;
  write: ((spec: Extract<SourceSpec, { kind: K }>, write: WriteSpec, change: Change, deps: SourceDeps) => Promise<void>) | null;
};

const SECRET_HEADER = /^(apikey|authorization|x-api-key|api-key|cookie)$/i;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PLACEHOLDER = /\$\{[A-Za-z_][A-Za-z0-9_]*\}/;

const bad = (problem: string): { ok: false; problem: string } => ({ ok: false, problem });
const text = (raw: Raw, key: string) => (typeof raw[key] === 'string' && raw[key] ? (raw[key] as string) : null);

const SOURCES: { [K in SourceKind]: SourceRule<K> } = {
  [SourceKind.Postgres]: {
    parse(raw) {
      const urlEnv = text(raw, 'urlEnv');
      const query = text(raw, 'query');
      if (!urlEnv || !ENV_NAME.test(urlEnv)) {
        return bad('source.urlEnv must be the variable name holding the connection string, for example DATABASE_URL. Never paste the connection string');
      }
      if (!query) {
        return bad('source.query is required for postgres');
      }

      return { ok: true, value: { kind: SourceKind.Postgres, urlEnv, query } };
    },
    read: readPostgres,
    write: writePostgres
  },
  [SourceKind.Http]: {
    parse(raw) {
      const url = text(raw, 'url');
      if (!url) {
        return bad('source.url is required for http');
      }
      const headers = (raw.headers ?? {}) as Record<string, unknown>;
      for (const [name, value] of Object.entries(headers)) {
        if (typeof value !== 'string') {
          return bad(`source.headers.${name} must be a string`);
        }
        if (SECRET_HEADER.test(name) && !PLACEHOLDER.test(value)) {
          return bad(`source.headers.${name} must be an env placeholder such as \${SUPABASE_ANON_KEY}, not the value`);
        }
      }
      const path = text(raw, 'path') ?? undefined;

      return { ok: true, value: { kind: SourceKind.Http, url, headers: headers as Record<string, string>, ...(path && { path }) } };
    },
    read: readHttp,
    write: null
  },
  [SourceKind.Files]: {
    parse(raw) {
      const path = text(raw, 'path');
      const format = Object.values(FileFormat).find((f) => f === raw.format);
      if (!path) {
        return bad('source.path is required for files');
      }
      if (!format) {
        return bad(`source.format must be one of ${Object.values(FileFormat).join(', ')}`);
      }
      const at = text(raw, 'at') ?? undefined;

      return { ok: true, value: { kind: SourceKind.Files, path, format, ...(at && { at }) } };
    },
    read: readFiles,
    write: null
  }
};

export const SOURCE_KINDS = Object.values(SourceKind);

export const isWritable = (kind: SourceKind) => SOURCES[kind].write !== null;

export function parseSource(raw: unknown): Parsed<SourceSpec> {
  const record = (raw ?? {}) as Raw;
  const kind = SOURCE_KINDS.find((k) => k === record.kind);
  if (!kind) {
    return bad(`source.kind must be one of ${SOURCE_KINDS.join(', ')}`);
  }

  return (SOURCES[kind].parse as (r: Raw) => Parsed<SourceSpec>)(record);
}

export function readSource(spec: SourceSpec, deps: SourceDeps): Promise<Row[]> {
  return (SOURCES[spec.kind].read as (s: SourceSpec, d: SourceDeps) => Promise<Row[]>)(spec, deps);
}

export function writeSource(spec: SourceSpec, write: WriteSpec, change: Change, deps: SourceDeps): Promise<void> {
  const writer = SOURCES[spec.kind].write as ((s: SourceSpec, w: WriteSpec, c: Change, d: SourceDeps) => Promise<void>) | null;
  if (!writer) {
    return Promise.reject(new Error(`${spec.kind} sources are read-only`));
  }

  return writer(spec, write, change, deps);
}
