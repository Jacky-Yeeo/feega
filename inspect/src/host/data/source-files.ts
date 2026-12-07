import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { FileFormat, SourceKind, type Cell, type Row, type SourceSpec } from './data-model';
import { exportedLiteral } from './literal';
import { at, rowsOf } from './json-rows';
import { cellOf } from './cells';

type Files = Extract<SourceSpec, { kind: SourceKind.Files }>;

export type FilesDeps = { root: string; fence: string };

const EXTENSIONS: Record<FileFormat, string[]> = {
  [FileFormat.Json]: ['.json'],
  [FileFormat.Csv]: ['.csv'],
  [FileFormat.Markdown]: ['.md', '.mdx'],
  [FileFormat.Ts]: ['.ts']
};

const SKIPPED = /(\.test|\.spec|\.d)\.ts$|^index\.ts$/;
const NUMERIC = /^-?\d+(\.\d+)?$/;
const FRONT = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export function csvRows(text: string): Row[] {
  const table: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
      continue;
    }
    if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(cell);
      table.push(row);
      row = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    table.push(row);
  }
  const [head = [], ...body] = table.filter((r) => r.some((v) => v !== ''));

  return body.map((values) => Object.fromEntries(head.map((name, i) => [name.trim(), scalar(values[i] ?? '')])));
}

function scalar(raw: string): Cell {
  if (raw === '') {
    return null;
  }

  return NUMERIC.test(raw) ? Number(raw) : raw;
}

function yamlValue(raw: string): Cell {
  const text = raw.trim();
  const quote = text[0];
  if ((quote === '"' || quote === "'") && text.endsWith(quote) && text.length > 1) {
    return text.slice(1, -1);
  }
  if (text === 'true' || text === 'false') {
    return text === 'true';
  }
  if (text === '' || text === 'null' || text === '~') {
    return null;
  }

  return NUMERIC.test(text) ? Number(text) : text;
}

export function markdownRow(text: string): Row {
  const found = FRONT.exec(text);
  const head = found?.[1] ?? '';
  const body = (found ? found[2] : text).trim();
  const row: Row = {};
  for (const line of head.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon > 0 && !line.startsWith(' ')) {
      row[line.slice(0, colon).trim()] = yamlValue(line.slice(colon + 1));
    }
  }

  return { ...row, body };
}

function rowsFrom(format: FileFormat, text: string, spec: Files): Row[] {
  if (format === FileFormat.Json) {
    return rowsOf(at(JSON.parse(text), spec.at));
  }
  if (format === FileFormat.Csv) {
    return csvRows(text);
  }
  if (format === FileFormat.Markdown) {
    return [markdownRow(text)];
  }

  return rowsOf(exportedLiteral(text, spec.at));
}

async function filesOf(root: string, fence: string, path: string, format: FileFormat): Promise<{ files: string[]; folder: boolean }> {
  const full = resolve(root, path);
  const realFence = await realpath(fence);
  const inside = relative(realFence, await realpath(full).catch(() => join(realFence, relative(resolve(fence), full))));
  if (inside.startsWith('..') || isAbsolute(inside)) {
    throw new Error(`"${path}" is outside the repository`);
  }
  const info = await stat(full).catch(() => null);
  if (!info) {
    throw new Error(`No such file or folder: ${path}`);
  }
  if (!info.isDirectory()) {
    return { files: [full], folder: false };
  }
  const names = (await readdir(full)).filter((n) => EXTENSIONS[format].includes(extname(n)) && !SKIPPED.test(n)).sort();

  return { files: names.map((n) => join(full, n)), folder: true };
}

export async function readFiles(spec: Files, { root, fence }: FilesDeps): Promise<Row[]> {
  const { files, folder } = await filesOf(root, fence, spec.path, spec.format);
  const rows: Row[] = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    try {
      const found = rowsFrom(spec.format, text, spec);
      rows.push(...(folder ? found.map((r) => ({ file: basename(file), ...r })) : found));
    } catch (error) {
      throw new Error(`${basename(file)}: ${(error as Error).message}`);
    }
  }

  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cellOf(v)])));
}
