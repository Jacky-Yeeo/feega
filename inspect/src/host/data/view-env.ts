import { SourceKind, type SourceSpec, type ViewSpec } from './data-model';

const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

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
