import { describe, expect, it } from 'vitest';
import { AskKind, SayKind } from '../../../../packages/share-protocol/src/ask';
import { MessageKind, StepKind, StepStatus, type AgentEntry } from '../../agent-steps';
import { ToView, type ViewMessage } from '../../messages';
import { SAYS_PER_MINUTE, SAYS_PER_SESSION, agentLog } from './agent-log';

const MINUTE_MS = 60_000;

function setup() {
  const posted: ViewMessage[] = [];
  let clock = 1_000;
  const log = agentLog({ post: (message) => void posted.push(message), now: () => clock });
  const entries = () => posted.filter((m): m is Extract<ViewMessage, { kind: ToView.AgentStep }> => m.kind === ToView.AgentStep).map((m) => m.entry);
  const steps = () => entries().flatMap((entry) => ('step' in entry ? [entry.step] : []));
  const messages = () => entries().flatMap((entry) => ('message' in entry ? [entry.message] : []));

  return { log, posted, steps, messages, tick: (ms: number) => (clock += ms) };
}

const said = (text: string, say = SayKind.Note) => ({ path: '', text, say });

describe('agentLog steps', () => {
  it('shows a read as running, then done, in the same row', async () => {
    const { log, steps } = setup();

    await log.run(AskKind.ReadFile, { path: 'src/Hero.svelte' }, async () => ({ text: 'x', png: null }));

    expect(steps().map((step) => [step.id, step.kind, step.label, step.status])).toEqual([
      ['a1', StepKind.Read, 'src/Hero.svelte', StepStatus.Running],
      ['a1', StepKind.Read, 'src/Hero.svelte', StepStatus.Done]
    ]);
  });

  it('labels a write with the summary the agent gave', async () => {
    const { log, steps } = setup();

    await log.run(AskKind.WriteFile, { path: 'src/Hero.svelte', content: 'x', summary: 'Shorten the headline' }, async () => ({ text: 'written', png: null, change: 7 }));

    expect(steps().at(-1)).toMatchObject({ kind: StepKind.Edit, label: 'Shorten the headline', status: StepStatus.Done });
  });

  it('marks a refused question as failed', async () => {
    const { log, steps } = setup();

    await log.run(AskKind.ReadFile, { path: 'a' }, async () => ({ text: null, png: null, error: 'no such file' }));

    expect(steps().at(-1)?.status).toBe(StepStatus.Failed);
  });

  it('marks a throwing question as failed and lets it throw', async () => {
    const { log, steps } = setup();

    await expect(log.run(AskKind.ReadFile, { path: 'a' }, async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(steps().at(-1)?.status).toBe(StepStatus.Failed);
  });

  it('shows no row for a status check or a message', async () => {
    const { log, steps } = setup();

    await log.run(AskKind.Status, undefined, async () => ({ text: '{}', png: null }));
    await log.run(AskKind.Say, said('hi'), async () => ({ text: 'ok', png: null }));

    expect(steps()).toEqual([]);
  });
});

describe('agentLog undo', () => {
  it('finds the journal change of a step, and marks the step undone', async () => {
    const { log, steps } = setup();
    await log.run(AskKind.WriteFile, { path: 'a', content: 'x' }, async () => ({ text: 'written', png: null, change: 7 }));

    expect(log.changeOf('a1')).toBe(7);
    log.undone(7, true);

    expect(steps().at(-1)).toMatchObject({ id: 'a1', status: StepStatus.Undone });
  });

  it('marks the step changed when the file moved on', async () => {
    const { log, steps } = setup();
    await log.run(AskKind.WriteFile, { path: 'a', content: 'x' }, async () => ({ text: 'written', png: null, change: 7 }));

    log.undone(7, false);

    expect(steps().at(-1)?.status).toBe(StepStatus.Changed);
  });

  it('knows nothing of a change it did not make', () => {
    expect(setup().log.changeOf('zz')).toBeNull();
  });
});

describe('agentLog say', () => {
  it('posts the text as a message of its kind', () => {
    const { log, messages } = setup();

    expect(log.say(said('Question?', SayKind.Question))).toBeNull();

    expect(messages()).toEqual([{ id: 'a1', kind: MessageKind.Question, text: 'Question?', at: 1_000 }]);
  });

  it('refuses the seventh message of a minute', () => {
    const { log, messages } = setup();

    Array.from({ length: SAYS_PER_MINUTE }, () => expect(log.say(said('a'))).toBeNull());

    expect(log.say(said('b'))).toMatch(/briefer/);
    expect(messages()).toHaveLength(SAYS_PER_MINUTE);
  });

  it('lets a message through again a minute later', () => {
    const { log, tick } = setup();
    Array.from({ length: SAYS_PER_MINUTE }, () => log.say(said('a')));

    tick(MINUTE_MS + 1);

    expect(log.say(said('b'))).toBeNull();
  });

  it('refuses past the session cap', () => {
    const { log, tick } = setup();
    Array.from({ length: SAYS_PER_SESSION }, () => (tick(MINUTE_MS), log.say(said('a'))));

    tick(MINUTE_MS);

    expect(log.say(said('b'))).toMatch(/briefer/);
  });
});

describe('agentLog pause', () => {
  it('tells the editors when it is paused and resumed', () => {
    const { log, posted } = setup();

    log.pause(true);
    log.pause(false);

    expect(posted).toEqual([
      { kind: ToView.AgentPause, paused: true },
      { kind: ToView.AgentPause, paused: false }
    ]);
    expect(log.paused()).toBe(false);
  });

  it('replays everything for an editor that opens late', async () => {
    const { log, posted } = setup();
    await log.run(AskKind.ReadFile, { path: 'a' }, async () => ({ text: 'x', png: null }));
    log.say(said('hi'));
    log.seen([{ userId: 'u1', name: 'Claude' }]);
    log.pause(true);
    posted.length = 0;

    log.replay();

    expect(posted.map((m) => m.kind)).toEqual([ToView.AgentStep, ToView.AgentStep, ToView.AgentPresence, ToView.AgentPause]);
    expect((posted[0] as { entry: AgentEntry }).entry).toMatchObject({ step: { id: 'a1', status: StepStatus.Done } });
  });
});
