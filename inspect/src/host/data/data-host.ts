import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { problemWith, typeOfCell } from './column-types';
import { ColumnType, ROW_MAX, ROW_PAGE, Shape, SourceKind, ViewMode, type DataResult, type DataSummary, type ViewSpec } from './data-model';
import { envOf } from './env-file';
import type { PgPort } from './pg-port';
import type { HttpPort } from './source-http';
import { readSource, writeSource, type SourceDeps } from './sources';
import { parseView } from './view-spec';

type DataMessage = Extract<HostMessage, { kind: ToHost.Data | ToHost.DataRun | ToHost.DataWrite }>;
type Deps = { root: () => string; fence: () => string; appUrl: () => string | null; post: (message: ViewMessage) => unknown; pg: PgPort; http: HttpPort };
type Loaded = { ok: true; spec: ViewSpec } | { ok: false; problem: string };

export const VIEWS_DIR = '.feega/views';
const VIEW_FILE = '.json';
const SAFE_ID = /^[A-Za-z0-9][\w.-]*$/;

const isScalar = (value: unknown) => value === null || ['string', 'number', 'boolean'].includes(typeof value);

export function dataHost({ root, fence, appUrl, post, pg, http }: Deps) {
  async function ids(): Promise<string[]> {
    const names = await readdir(join(root(), VIEWS_DIR)).catch(() => [] as string[]);

    return names.filter((n) => n.endsWith(VIEW_FILE)).map((n) => basename(n, VIEW_FILE)).sort();
  }

  async function load(id: string): Promise<Loaded> {
    if (!SAFE_ID.test(id)) {
      return { ok: false, problem: `No view named "${id}"` };
    }
    const text = await readFile(join(root(), VIEWS_DIR, `${id}${VIEW_FILE}`), 'utf8').catch(() => null);
    if (text === null) {
      return { ok: false, problem: `No view named "${id}"` };
    }
    const parsed = parseView(text);

    return parsed.ok ? { ok: true, spec: parsed.view } : { ok: false, problem: parsed.problem };
  }

  const limits = new Map<string, number>();

  async function deps(): Promise<SourceDeps & { scrub: (text: string) => string }> {
    const env = await envOf(root());

    return { root: root(), fence: fence(), env, pg, http, appUrl: appUrl(), scrub: env.scrub };
  }

  const summaryOf = (id: string, loaded: Loaded): DataSummary =>
    loaded.ok
      ? { id, title: loaded.spec.title, description: loaded.spec.description, shape: loaded.spec.show.shape, source: loaded.spec.source.kind, mode: loaded.spec.mode }
      : { id, title: id, description: '', shape: Shape.Table, source: SourceKind.Files, mode: ViewMode.Read, problem: loaded.problem };

  async function result(id: string, limit: number): Promise<DataResult> {
    const loaded = await load(id);
    const at = Date.now();
    if (!loaded.ok) {
      return { id, title: id, description: '', shape: Shape.Table, show: { shape: Shape.Table }, mode: ViewMode.Read, source: SourceKind.Files, rows: [], total: 0, at, error: loaded.problem };
    }
    const { spec } = loaded;
    const base = { id, title: spec.title, description: spec.description, shape: spec.show.shape, show: spec.show, mode: spec.mode, source: spec.source.kind, at, write: spec.write, highlight: spec.highlight };
    const context = await deps();
    try {
      const all = await readSource(spec.source, context);

      return { ...base, rows: all.slice(0, limit), total: all.length };
    } catch (error) {
      return { ...base, rows: [], total: 0, error: context.scrub((error as Error).message) };
    }
  }

  async function run(id: string, asked?: number) {
    const limit = Math.min(ROW_MAX, Math.max(ROW_PAGE, asked ?? limits.get(id) ?? ROW_PAGE));
    limits.set(id, limit);
    post({ kind: ToView.DataResult, result: await result(id, limit) });
  }

  async function list() {
    const names = await ids();
    const summaries = await Promise.all(names.map(async (id) => summaryOf(id, await load(id))));
    post({ kind: ToView.DataList, views: summaries });
  }

  async function write(m: Extract<DataMessage, { kind: ToHost.DataWrite }>) {
    const refused = (id: string, reason: string) => post({ kind: ToView.DataWritten, id, key: m.key, column: m.column, ok: false, reason });

    if (m.confirmed !== true) {
      return refused(m.id, 'Confirm the change to write it');
    }
    const loaded = await load(m.id);
    if (!loaded.ok) {
      return refused(m.id, loaded.problem);
    }
    const { spec } = loaded;
    if (spec.mode !== ViewMode.Write || !spec.write) {
      return refused(m.id, 'This view is read-only');
    }
    if (!spec.write.columns.includes(m.column)) {
      return refused(m.id, `The view does not allow editing "${m.column}"`);
    }
    const type = spec.write.types?.[m.column] ?? typeOfCell(m.value) ?? ColumnType.Text;
    const problem = isScalar(m.value) ? problemWith(type, m.value) : 'expects a single value';
    if (problem) {
      return refused(m.id, `"${m.column}" ${problem}`);
    }
    const context = await deps();
    try {
      await writeSource(spec.source, spec.write, { key: m.key, column: m.column, value: m.value }, context);
    } catch (error) {
      return refused(m.id, context.scrub((error as Error).message));
    }
    post({ kind: ToView.DataWritten, id: m.id, key: m.key, column: m.column, ok: true });
    await run(m.id);
  }

  const handlers = {
    [ToHost.Data]: list,
    [ToHost.DataRun]: (m: Extract<DataMessage, { kind: ToHost.DataRun }>) => run(m.id, m.limit),
    [ToHost.DataWrite]: write
  } as Record<DataMessage['kind'], (m: never) => Promise<unknown>>;

  return { handle: (m: DataMessage) => handlers[m.kind](m as never) };
}
