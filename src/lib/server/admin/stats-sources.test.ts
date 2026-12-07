import { describe, expect, it, vi } from 'vitest';
import type { SourceRow } from '$lib/admin/sources';
import { loadSources, type SourceRowSource } from './stats-sources';

const RANGE = { preset: '7d', from: '2026-12-02', to: '2026-12-04' } as const;

const row = (install: string, event: string, extra: Partial<SourceRow> = {}): SourceRow => ({
  install_id: install,
  created_at: '2026-12-03T10:00:00Z',
  event,
  editor: 'other',
  host: 'kiro',
  launched_by: null,
  agent: null,
  session_id: null,
  ci: null,
  ...extra
});

const sourceOf = (rows: SourceRow[], excluded: string[] = []): SourceRowSource => ({
  sourcesSince: vi.fn(async () => rows),
  excludedInstalls: vi.fn(async () => excluded)
});

describe('loadSources', () => {
  it('asks the source for rows since the start of the range', async () => {
    const source = sourceOf([]);

    await loadSources(source, RANGE, new URLSearchParams());

    expect(source.sourcesSince).toHaveBeenCalledWith('2026-12-02');
  });

  it('leaves out bot rows and the installs of internal devices', async () => {
    const rows = [row('a', 'install'), row('b', 'install', { ci: true }), row('c', 'install'), row('d', 'install')];

    const { sources } = await loadSources(sourceOf(rows, ['c']), RANGE, new URLSearchParams());

    expect(sources.hosts[0]).toMatchObject({ id: 'kiro', installs: 2 });
  });

  it('keeps the internal devices when the scope includes them', async () => {
    const rows = [row('a', 'install'), row('c', 'install')];
    const source = sourceOf(rows, ['c']);

    const { sources } = await loadSources(source, RANGE, new URLSearchParams('internal=include'));

    expect(sources.hosts[0]).toMatchObject({ installs: 2 });
    expect(source.excludedInstalls).not.toHaveBeenCalled();
  });

  it('answers with the internal scope the page shows', async () => {
    const { internal } = await loadSources(sourceOf([]), RANGE, new URLSearchParams());

    expect(internal).toEqual({ scope: 'exclude', ready: true });
  });
});
