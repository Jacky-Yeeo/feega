import { describe, expect, it } from 'vitest';
import { AgentView, EMPTY_FEED, MessageKind, NOT_CONNECTED, PROMPTS, Problem, StepKind, StepStatus, agentOf, connectLink, feedWith, lastStepFlash, undoable, working, type AgentFeed, type AgentStep, type CloudAgent } from './cloud-agent';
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
});

const CLAUDE = { userId: 'u1', name: 'Claude' };
const feed = (over: Partial<AgentFeed> = {}): AgentFeed => ({ ...EMPTY_FEED, ...over });

describe('the feed of what the agent does', () => {
  it('updates the row of a step in place, and adds a new one at the end', () => {
    const running = feedWith(EMPTY_FEED, { step: step({ id: 'a1', status: StepStatus.Running }) });
    const done = feedWith(running, { step: step({ id: 'a1' }) });
    const next = feedWith(done, { step: step({ id: 'a2', label: 'Read hero' }) });

    expect(next.steps.map((row) => [row.id, row.status])).toEqual([['a1', StepStatus.Done], ['a2', StepStatus.Done]]);
  });

  it('appends a message once', () => {
    const message = { id: 'a3', kind: MessageKind.Note, text: 'Starting', at: 5 };

    const once = feedWith(feedWith(EMPTY_FEED, { message }), { message });

    expect(once.messages).toEqual([message]);
  });
});

describe('the agent shown in the panel', () => {
  it('asks to connect when nobody is connected and nothing happened', () => {
    expect(agentOf(EMPTY_FEED, 'northwind')).toMatchObject({ view: AgentView.Setup, prompts: PROMPTS, project: 'northwind' });
  });

  it('is connected and idle when the agent is present and not working', () => {
    expect(agentOf(feed({ present: [CLAUDE] }), 'northwind')).toMatchObject({ view: AgentView.Idle, connector: 'Claude' });
  });

  it('is working while a step runs', () => {
    expect(agentOf(feed({ present: [CLAUDE], steps: [step({ status: StepStatus.Running })] }), 'northwind').view).toBe(AgentView.Working);
  });

  it('keeps the history after the agent left', () => {
    expect(agentOf(feed({ steps: [step({})] }), 'northwind').view).toBe(AgentView.Idle);
  });

  it('shows the paused problem while the user has paused it', () => {
    expect(agentOf(feed({ present: [CLAUDE], paused: true }), 'northwind')).toMatchObject({ paused: true, problem: Problem.Paused });
    expect(agentOf(feed({ present: [CLAUDE] }), 'northwind').problem).toBeNull();
  });
});
