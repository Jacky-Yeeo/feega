import { SourceKind, type Row, type SourceSpec } from './data-model';
import type { Env } from './env-file';
import { at, rowsOf } from './json-rows';

type Http = Extract<SourceSpec, { kind: SourceKind.Http }>;

export type HttpReply = { status: number; text: string };
export type HttpPort = (url: string, headers: Record<string, string>) => Promise<HttpReply>;
export type HttpDeps = { env: Env; http: HttpPort; appUrl: string | null };

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const WEB = /^https?:\/\//i;

export const realHttp: HttpPort = async (url, headers) => {
  const response = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
  const text = await response.text();

  return { status: response.status, text: text.slice(0, MAX_BYTES) };
};

function addressOf(url: string, appUrl: string | null): string {
  if (WEB.test(url)) {
    return url;
  }
  if (!url.startsWith('/')) {
    throw new Error(`The URL must start with / (the running app) or http(s)://, got "${url}"`);
  }
  if (!appUrl) {
    throw new Error('The dev server is not running, so the app route cannot be reached');
  }

  return new URL(url, appUrl).toString();
}

function reasonOf(error: unknown): string {
  const cause = (error as { cause?: { code?: string; message?: string } }).cause;
  const code = cause?.code;
  if (code === 'ECONNREFUSED') {
    return 'connection refused';
  }
  if (code === 'ENOTFOUND') {
    return 'host not found';
  }

  return cause?.message ?? (error as Error).message;
}

export async function readHttp(spec: Http, { env, http, appUrl }: HttpDeps): Promise<Row[]> {
  const url = addressOf(env.fill(spec.url), appUrl);
  const headers = Object.fromEntries(Object.entries(spec.headers).map(([name, value]) => [name, env.fill(value)]));
  const reply = await http(url, headers).catch((error: unknown) => {
    throw new Error(`Could not reach ${url}: ${reasonOf(error)}`);
  });
  if (reply.status >= 400) {
    throw new Error(`HTTP ${reply.status} from ${url}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(reply.text);
  } catch {
    throw new Error(`${url} did not return JSON`);
  }

  return rowsOf(at(json, spec.path));
}
