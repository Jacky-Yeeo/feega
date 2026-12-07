import { describe, expect, it } from 'vitest';
import { Grain, VisitStep, buildVisitFunnel, type VisitRow } from './visit-funnel';

const RANGE = { from: '2026-11-30', to: '2026-12-02' };
const TODAY = '2026-12-12';

const row = (install_id: string, event: string, day: string): VisitRow => ({ install_id, event, created_at: `${day}T10:00:00Z` });

const journey = (id: string, day: string, events: string[], later: string[] = []): VisitRow[] => [row(id, 'install', day), ...events.map((event) => row(id, event, day)), ...later.map((when) => row(id, 'opened', when))];

const visits = { [Grain.Day]: new Map([['2026-11-30', 100], ['2026-12-01', 50]]), [Grain.Week]: new Map([['2026-11-30', 150]]) };

const rows = [
  ...journey('a', '2026-11-30', ['opened', 'preview_ready', 'first_edit'], ['2026-12-08']),
  ...journey('b', '2026-11-30', ['opened', 'preview_ready']),
  ...journey('c', '2026-12-01', ['opened']),
  ...journey('agent', '2026-12-01', ['mcp_opened'])
];

const build = (input = rows, v: typeof visits | null = visits) => buildVisitFunnel(input, v, RANGE, TODAY);

const cell = (periods: ReturnType<typeof build>[Grain], start: string, step: VisitStep) => periods.find((period) => period.start === start)?.cells[step];

describe('buildVisitFunnel', () => {
  it('buckets installs by the day they appeared', () => {
    const { day } = build();

    expect(cell(day, '2026-11-30', VisitStep.Installs)).toEqual({ count: 2, of: 100, percent: 2 });
    expect(cell(day, '2026-12-01', VisitStep.Installs)).toMatchObject({ count: 2, of: 50 });
  });

  it('counts a step only for installs that passed the one before', () => {
    const { week } = build();

    expect(cell(week, '2026-11-30', VisitStep.Opened)).toEqual({ count: 2, of: 3, percent: 67 });
    expect(cell(week, '2026-11-30', VisitStep.FirstEdit)).toEqual({ count: 1, of: 2, percent: 50 });
  });

  it('opens the editor only on preview ready', () => {
    const { day } = build();

    expect(cell(day, '2026-12-01', VisitStep.Opened)).toMatchObject({ count: 0 });
  });

  it('counts D7 retention among first editors that are old enough', () => {
    const { day } = build();

    expect(cell(day, '2026-11-30', VisitStep.Retained)).toEqual({ count: 1, of: 1, percent: 100 });
  });

  it('leaves D7 empty while the cohort is younger than seven days', () => {
    const { day } = buildVisitFunnel(rows, visits, RANGE, '2026-12-04');

    expect(cell(day, '2026-11-30', VisitStep.Retained)).toEqual({ count: 0, of: 0, percent: null });
  });

  it('shows visits as n/a when the traffic source has none', () => {
    const { day } = build(rows, null);

    expect(cell(day, '2026-11-30', VisitStep.Visits)).toEqual({ count: null, of: null, percent: null });
    expect(cell(day, '2026-11-30', VisitStep.Installs)).toEqual({ count: 2, of: null, percent: null });
  });

  it('keeps agent-only installs out of the editor steps and reports them', () => {
    const { day } = build();

    expect(day.find((period) => period.start === '2026-12-01')?.agentOnly).toBe(1);
    expect(cell(day, '2026-12-01', VisitStep.Opened)).toMatchObject({ of: 1 });
  });

  it('lists every day and week of the range', () => {
    const { day, week } = build();

    expect(day.map((period) => period.start)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    expect(week.map((period) => period.start)).toEqual(['2026-11-30']);
  });
});
