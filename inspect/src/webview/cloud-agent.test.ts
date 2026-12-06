import { describe, expect, it } from 'vitest';
import { AgentView, NOT_CONNECTED, Problem, StepKind, StepStatus, connectLink, lastStepFlash, paused, undoable, undone, working, type AgentStep, type CloudAgent } from './cloud-agent';
import { qrMatrix } from './qr';

const step = (over: Partial<AgentStep>): AgentStep => ({ id: 's', kind: StepKind.Edit, label: 'Edited hero headline', at: 0, status: StepStatus.Done, ...over });
const HERO = { file: 'src/routes/+page.svelte', line: 12, col: 4 };
const agent = (steps: AgentStep[]): CloudAgent => ({ ...NOT_CONNECTED, view: AgentView.Working, steps });

describe('the connect link', () => {
  it('prefills the Feega connector for Claude', () => {
    expect(connectLink()).toBe('https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp');
  });

  it('fits in a QR the phone can scan', () => {
    const matrix = qrMatrix(connectLink());
    expect(matrix.length).toBe(41);
    expect(matrix[0].slice(0, 7)).toEqual(Array(7).fill(true));
    expect(matrix[3].slice(0, 7)).toEqual([true, false, true, true, true, false, true]);
  });
});

describe('steps', () => {
  it('offers undo for a finished edit only', () => {
    expect(undoable(step({}))).toBe(true);
    expect(undoable(step({ status: StepStatus.Running }))).toBe(false);
    expect(undoable(step({ status: StepStatus.Undone }))).toBe(false);
    expect(undoable(step({ kind: StepKind.Run }))).toBe(false);
  });

  it('is working while a step runs', () => {
    expect(working(agent([step({ status: StepStatus.Running })]))).toBe(true);
    expect(working(agent([step({})]))).toBe(false);
  });

  it('flashes the element of the latest finished edit', () => {
    expect(lastStepFlash(agent([step({ flash: HERO }), step({ id: 't', kind: StepKind.Run })]))?.flash).toEqual(HERO);
    expect(lastStepFlash(agent([step({ flash: HERO, status: StepStatus.Running })]))).toBeNull();
  });

  it('marks a step undone', () => {
    expect(undone(agent([step({})]), 's', false).steps[0].status).toBe(StepStatus.Undone);
  });

  it('keeps the file and says it changed when the file moved on', () => {
    expect(undone(agent([step({})]), 's', true).steps[0].status).toBe(StepStatus.Changed);
  });
});

describe('pause', () => {
  it('shows the paused problem and clears it on resume', () => {
    expect(paused(agent([]), true).problem).toBe(Problem.Paused);
    expect(paused(paused(agent([]), true), false).problem).toBeNull();
  });
});
