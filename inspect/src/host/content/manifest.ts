import { FieldType, isFieldType, ruleOf } from './field-types';
import { parsePublish, type PublishConfig } from './publish-policy';

export const MANIFEST_FILE = 'feega.content.json';

export type Field = { id: string; label: string; group: string; type: FieldType; at: string; tag: string; max?: number };

export type Manifest = { version: 1; base: string; fields: Field[]; publish?: PublishConfig };

export type Parsed = { ok: true; manifest: Manifest } | { ok: false; problems: string[] };

const VERSION = 1;
const DEFAULT_BASE = 'main';
const ID = /^[a-z0-9][a-z0-9._-]*$/;
const SOURCE = /^[^:\0]+:[1-9]\d*:[1-9]\d*$/;
const PARENT_PATH = /(^|\/)\.\.(\/|$)/;
const INDENT = 2;

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function problemsOf(raw: Record<string, unknown>, index: number): string[] {
  const name = `field ${index + 1}${isText(raw.id) ? ` (${raw.id})` : ''}`;
  const problems: string[] = [];
  if (!isText(raw.id) || !ID.test(raw.id)) {
    problems.push(`${name}: id "${String(raw.id)}" must be lowercase letters, digits, dot, dash`);
  }
  if (!isText(raw.label)) {
    problems.push(`${name}: label is missing`);
  }
  if (!isText(raw.group)) {
    problems.push(`${name}: group is missing`);
  }
  if (!isFieldType(raw.type)) {
    problems.push(`${name}: type "${String(raw.type)}" is not one of ${Object.values(FieldType).join(', ')}`);
  }
  if (typeof raw.at !== 'string' || !SOURCE.test(raw.at) || PARENT_PATH.test(raw.at) || raw.at.startsWith('/')) {
    problems.push(`${name}: at "${String(raw.at)}" must be a file inside the project as file:line:col`);
  }
  if (!isText(raw.tag)) {
    problems.push(`${name}: tag is missing`);
  }
  if (raw.max !== undefined && (!Number.isInteger(raw.max) || (raw.max as number) < 1)) {
    problems.push(`${name}: max must be a whole number above 0`);
  }
  return problems;
}

function duplicates(fields: Field[]): string[] {
  const ids = new Set<string>();
  const spots = new Set<string>();
  const found: string[] = [];
  for (const { id, at, type } of fields) {
    const spot = `${at} ${ruleOf(type).write}`;
    ids.has(id) && found.push(`id ${id} is declared twice`);
    spots.has(spot) && found.push(`${at} is declared twice for ${ruleOf(type).write}`);
    ids.add(id);
    spots.add(spot);
  }
  return found;
}

export function parseManifest(text: string): Parsed {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, problems: ['the manifest is not valid JSON'] };
  }
  if (!isRecord(raw) || raw.version !== VERSION || !Array.isArray(raw.fields)) {
    return { ok: false, problems: [`the manifest needs "version": ${VERSION} and a "fields" list`] };
  }
  const entries = raw.fields.map((f) => (isRecord(f) ? f : {}));
  const problems = entries.flatMap(problemsOf);
  if (problems.length) {
    return { ok: false, problems };
  }
  const fields = entries.map(({ id, label, group, type, at, tag, max }) => ({ id, label, group, type, at, tag, ...(max !== undefined && { max }) }) as Field);
  const repeated = duplicates(fields);
  const base = isText(raw.base) ? raw.base : DEFAULT_BASE;
  const publish = parsePublish(raw.publish);
  if (!publish.ok) {
    return publish;
  }

  return repeated.length ? { ok: false, problems: repeated } : { ok: true, manifest: { version: VERSION, base, fields, ...(publish.config && { publish: publish.config }) } };
}

export const fieldById = (manifest: Manifest, id: string) => manifest.fields.find((f) => f.id === id);

export const fieldAt = (manifest: Manifest, source: string) => manifest.fields.find((f) => f.at === source);

export const addField = (manifest: Manifest, field: Field): Manifest => ({ ...manifest, fields: [...manifest.fields, field] });

export const serializeManifest = (manifest: Manifest) => `${JSON.stringify(manifest, null, INDENT)}\n`;

export const deployOf = (manifest: Manifest) => manifest.publish?.deploy ?? manifest.base;
