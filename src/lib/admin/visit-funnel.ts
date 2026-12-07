import { agentOnlyInstalls, editorRows } from './agent-only';

export enum Grain {
  Day = 'day',
  Week = 'week'
}

export enum VisitStep {
  Visits = 'visits',
  Installs = 'installs',
  Opened = 'opened',
  FirstEdit = 'first_edit',
  Retained = 'retained_d7'
}

enum Scope {
  Everyone = 'everyone',
  Editor = 'editor'
}

export type VisitRow = { install_id: string; event: string; created_at: string };

export type Visits = Record<Grain, Map<string, number>>;

export type Cell = { count: number | null; of: number | null; percent: number | null };

export type Period = { start: string; cells: Record<VisitStep, Cell>; agentOnly: number };

type Facts = { day: string; events: Set<string>; activeDays: string[]; agentOnly: boolean };

type StepDef = {
  step: VisitStep;
  label: string;
  from: VisitStep | null;
  scope: Scope;
  reached: (facts: Facts) => boolean;
  eligible: (facts: Facts, today: string) => boolean;
};

const MS_PER_DAY = 86_400_000;
const RETENTION_DAYS = 7;
const DAYS_PER_WEEK = 7;
const MONDAY_OFFSET = 6;
const PERCENT = 100;
const INSTALL_EVENT = 'install';
const DAY_LENGTH = 10;

const shiftDay = (day: string, days: number) => new Date(Date.parse(day) + days * MS_PER_DAY).toISOString().slice(0, DAY_LENGTH);

const always = () => true;

const has = (event: string) => (facts: Facts) => facts.events.has(event);

const matured = (facts: Facts, today: string) => shiftDay(facts.day, RETENTION_DAYS) <= today;

const returned = (facts: Facts) => facts.activeDays.some((day) => day >= shiftDay(facts.day, RETENTION_DAYS));

export const VISIT_STEPS: readonly StepDef[] = [
  { step: VisitStep.Visits, label: 'Site visits', from: null, scope: Scope.Everyone, reached: always, eligible: always },
  { step: VisitStep.Installs, label: 'Installs', from: VisitStep.Visits, scope: Scope.Everyone, reached: always, eligible: always },
  { step: VisitStep.Opened, label: 'Editor opened', from: VisitStep.Installs, scope: Scope.Editor, reached: has('preview_ready'), eligible: always },
  { step: VisitStep.FirstEdit, label: 'First edit', from: VisitStep.Opened, scope: Scope.Editor, reached: has('first_edit'), eligible: always },
  { step: VisitStep.Retained, label: 'Retained D7', from: VisitStep.FirstEdit, scope: Scope.Editor, reached: returned, eligible: matured }
];

const GRAIN_START: Record<Grain, (day: string) => string> = {
  [Grain.Day]: (day) => day,
  [Grain.Week]: (day) => shiftDay(day, -((new Date(day).getUTCDay() + MONDAY_OFFSET) % DAYS_PER_WEEK))
};

const percent = (count: number, of: number) => Math.round((count / of) * PERCENT);

const cellOf = (count: number | null, of: number | null): Cell => ({ count, of, percent: count === null || of === null || of === 0 ? null : percent(count, of) });

function factsOf(rows: VisitRow[]) {
  const agentOnly = agentOnlyInstalls(rows);
  const active = new Map<string, string[]>();

  for (const row of editorRows(rows)) {
    active.set(row.install_id, [...(active.get(row.install_id) ?? []), row.created_at.slice(0, DAY_LENGTH)]);
  }

  const byInstall = new Map<string, Facts>();

  for (const row of rows) {
    const own = byInstall.get(row.install_id) ?? { day: '', events: new Set<string>(), activeDays: active.get(row.install_id) ?? [], agentOnly: agentOnly.has(row.install_id) };

    own.events.add(row.event);
    if (row.event === INSTALL_EVENT) {
      own.day = row.created_at.slice(0, DAY_LENGTH);
    }
    byInstall.set(row.install_id, own);
  }

  return [...byInstall.values()].filter((facts) => facts.day !== '');
}

function periodOf(start: string, members: Facts[], visits: number | null, today: string): Period {
  const reached = new Map<VisitStep, Facts[]>();
  const cells = {} as Record<VisitStep, Cell>;

  for (const def of VISIT_STEPS) {
    if (def.step === VisitStep.Visits) {
      cells[def.step] = cellOf(visits, null);
      continue;
    }

    const parent = def.from === VisitStep.Visits ? members : (reached.get(def.from as VisitStep) ?? []);
    const base = parent.filter((facts) => (def.scope === Scope.Editor ? !facts.agentOnly : true) && def.eligible(facts, today));
    const own = base.filter(def.reached);

    reached.set(def.step, own);
    cells[def.step] = cellOf(own.length, def.from === VisitStep.Visits ? visits : base.length);
  }

  return { start, cells, agentOnly: members.filter((facts) => facts.agentOnly).length };
}

function periodsOf(grain: Grain, facts: Facts[], range: { from: string; to: string }, visits: Map<string, number> | null, today: string) {
  const starts = new Set<string>();

  for (let day = range.from; day <= range.to; day = shiftDay(day, 1)) {
    starts.add(GRAIN_START[grain](day));
  }

  return [...starts].map((start) => periodOf(start, facts.filter((entry) => GRAIN_START[grain](entry.day) === start), visits ? (visits.get(start) ?? 0) : null, today));
}

export function buildVisitFunnel(rows: VisitRow[], visits: Visits | null, range: { from: string; to: string }, today: string) {
  const facts = factsOf(rows).filter((entry) => entry.day >= range.from && entry.day <= range.to);

  return {
    [Grain.Day]: periodsOf(Grain.Day, facts, range, visits?.[Grain.Day] ?? null, today),
    [Grain.Week]: periodsOf(Grain.Week, facts, range, visits?.[Grain.Week] ?? null, today)
  };
}
