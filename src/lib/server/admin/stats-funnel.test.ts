import { describe, expect, it, vi } from 'vitest';
import type { UsageRow } from '$lib/admin/usage-row';
import { loadFunnel, parseFunnelFilters } from './stats-funnel';
import { TrafficStatus, type TrafficSource } from './traffic-vercel';
import type { UsageRowSource } from './usage-rows';

const RANGE = { preset: '7d', from: '2026-12-02', to: '2026-12-04' } as const;

const NOW = new Date('2026-12-10T12:00:00Z');

const silent: TrafficSource = { visits: async () => ({ status: TrafficStatus.NoToken }) };

let counter = 0;

const row = (install: string, event: string, minute: number, extra: Partial<UsageRow> = {}): UsageRow => ({
  id: `e${++counter}`,
  created_at: `2026-12-03T10:${String(minute).padStart(2, '0')}:00Z`,
  install_id: install,
  session_id: 's1',
  event,
  ext_version: '0.5.9',
  editor: 'npx',
  os: 'darwin',
  framework: 'next',
  country: 'IT',
  error_class: null,
  error_hint: null,
  area: null,
  ci: null,
  ...extra
});

const sourceOf = (rows: UsageRow[], excluded: string[] = []): UsageRowSource => ({
  since: vi.fn(async () => rows),
  errorsSince: vi.fn(),
  around: vi.fn(),
  excludedInstalls: vi.fn(async () => excluded)
});

describe('parseFunnelFilters', () => {
  it('reads surface, os and framework from the query', () => {
    expect(parseFunnelFilters(new URLSearchParams('surface=vscode&os=win32'))).toEqual({ surface: 'vscode', os: 'win32', framework: '' });
  });
});

describe('loadFunnel', () => {
  const rows = [row('a', 'install', 0), row('a', 'opened', 1), row('b', 'install', 0), row('b', 'opened', 1, { ci: true }), row('c', 'install', 0, { ci: true })];

  it('asks the source for rows since the start of the range', async () => {
    const source = sourceOf(rows);

    await loadFunnel(source, RANGE, new URLSearchParams(), silent, NOW);

    expect(source.since).toHaveBeenCalledWith('2026-12-02');
  });

  it('drops the rows the exclusion hook rejects before counting', async () => {
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams(), silent, NOW);

    expect(data.funnel.total).toBe(2);
    expect(data.funnel.nodes.find((node) => node.id === 'opened')?.count).toBe(1);
  });

  it('keeps the requested filters in the result', async () => {
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams('os=darwin'), silent, NOW);

    expect(data.filters.os).toBe('darwin');
  });

  it('drops the installs the database marks internal by default', async () => {
    const data = await loadFunnel(sourceOf(rows, ['a']), RANGE, new URLSearchParams(), silent, NOW);

    expect(data.funnel.total).toBe(1);
  });

  it('tells the header which scope is on', async () => {
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams('internal=include'), silent, NOW);

    expect(data.internal).toEqual({ scope: 'include', ready: true });
  });

  it('keeps internal installs when the scope is include', async () => {
    const source = sourceOf(rows, ['a']);
    const data = await loadFunnel(source, RANGE, new URLSearchParams('internal=include'), silent, NOW);

    expect(data.funnel.total).toBe(2);
    expect(source.excludedInstalls).not.toHaveBeenCalled();
  });

  it('leaves agent-only installs out of the editor funnel', async () => {
    const agent = [row('x', 'install', 0), row('x', 'opened', 1), row('x', 'mcp_session', 2)];
    const data = await loadFunnel(sourceOf([...rows, ...agent]), RANGE, new URLSearchParams(), silent, NOW);

    expect(data.funnel.total).toBe(2);
    expect(data.visitFunnel.day.find((period) => period.start === '2026-12-03')?.agentOnly).toBe(1);
  });

  it('reads site visits per day and per week from the traffic source', async () => {
    const visits = vi.fn(async ({ by }: { by: string }) => ({ status: TrafficStatus.Ok as const, rows: [{ key: by === 'day' ? '2026-12-03T00:00:00.000Z' : '2026-11-30T00:00:00.000Z', visitors: 40, pageviews: 50 }] }));
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams(), { visits }, NOW);

    expect(data.visitFunnel.day.find((period) => period.start === '2026-12-03')?.cells.visits.count).toBe(40);
    expect(data.visitFunnel.week[0].cells.visits.count).toBe(40);
  });

  it('shows no visits when the traffic source fails', async () => {
    const failing: TrafficSource = { visits: async () => ({ status: TrafficStatus.Failed }) };
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams(), failing, NOW);

    expect(data.visitFunnel.day[0].cells.visits.count).toBeNull();
  });
});
