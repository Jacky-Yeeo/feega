import type { AgentPresent } from '../../../../packages/share-protocol/src/frame';
import { AskKind, SayKind, type Answered, type AskArgs } from '../../../../packages/share-protocol/src/ask';
import { MessageKind, StepKind, StepStatus, type AgentEntry, type AgentMessage, type AgentStep } from '../../agent-steps';
import { ToView, type ViewMessage } from '../../messages';

export type Reply = Answered & { change?: number };

type StepRule = { kind: StepKind; label: (args?: AskArgs) => string };

export const SAYS_PER_MINUTE = 6;
export const SAYS_PER_SESSION = 40;

const MINUTE_MS = 60_000;
const ID_PREFIX = 'a';
const TOO_MANY_SAYS = 'Too many messages. Be briefer: one or two sentences, and only at the start, on a question and at the end.';

const pathOrRoot = (args?: AskArgs): string => args?.path || 'the project';

const STEP_RULES: Record<AskKind, StepRule | null> = {
  [AskKind.Selection]: { kind: StepKind.Read, label: () => 'the selection' },
  [AskKind.Changes]: { kind: StepKind.Read, label: () => 'the changes' },
  [AskKind.Screenshot]: { kind: StepKind.Screenshot, label: () => '' },
  [AskKind.ReadFile]: { kind: StepKind.Read, label: pathOrRoot },
  [AskKind.WriteFile]: { kind: StepKind.Edit, label: (args) => args?.summary ?? pathOrRoot(args) },
  [AskKind.Status]: null,
  [AskKind.ListFiles]: { kind: StepKind.Read, label: (args) => `files in ${pathOrRoot(args)}` },
  [AskKind.SearchFiles]: { kind: StepKind.Read, label: (args) => `"${args?.query ?? ''}"` },
  [AskKind.Undo]: { kind: StepKind.Run, label: (args) => `undo of step ${args?.id ?? ''}` },
  [AskKind.Say]: null,
  [AskKind.Render]: { kind: StepKind.Screenshot, label: (args) => args?.route ?? '' },
  [AskKind.Context]: null,
  [AskKind.Routes]: { kind: StepKind.Read, label: () => 'the pages' }
};

const MESSAGE_KINDS: Record<SayKind, MessageKind> = {
  [SayKind.Note]: MessageKind.Note,
  [SayKind.Question]: MessageKind.Question,
  [SayKind.Done]: MessageKind.Done
};

export type AgentLogDeps = { post: (message: ViewMessage) => unknown; now: () => number };

export function agentLog({ post, now }: AgentLogDeps) {
  const steps: AgentStep[] = [];
  const messages: AgentMessage[] = [];
  const changes = new Map<string, number>();
  let said: number[] = [];
  let counter = 0;
  let isPaused = false;
  let present: AgentPresent[] = [];

  const nextId = () => `${ID_PREFIX}${++counter}`;

  const shown = (entry: AgentEntry) => post({ kind: ToView.AgentStep, entry });

  const stepStatus = (id: string, status: StepStatus) => {
    const index = steps.findIndex((step) => step.id === id);
    if (index < 0) {
      return;
    }
    steps[index] = { ...steps[index], status };
    shown({ step: steps[index] });
  };

  async function run(kind: AskKind, args: AskArgs | undefined, work: () => Promise<Reply>): Promise<Reply> {
    const rule = STEP_RULES[kind];
    if (!rule) {
      return work();
    }

    const id = nextId();
    const step: AgentStep = { id, kind: rule.kind, label: rule.label(args), at: now(), status: StepStatus.Running };
    steps.push(step);
    shown({ step });

    try {
      const reply = await work();
      if (reply.change !== undefined) {
        changes.set(id, reply.change);
      }
      stepStatus(id, reply.error === undefined ? StepStatus.Done : StepStatus.Failed);

      return reply;
    } catch (failure) {
      stepStatus(id, StepStatus.Failed);
      throw failure;
    }
  }

  function say(args: AskArgs): string | null {
    const at = now();
    const recent = said.filter((when) => at - when < MINUTE_MS);
    if (recent.length >= SAYS_PER_MINUTE || messages.length >= SAYS_PER_SESSION) {
      return TOO_MANY_SAYS;
    }
    said = [...recent, at];

    const message: AgentMessage = { id: nextId(), kind: MESSAGE_KINDS[args.say as SayKind], text: args.text ?? '', at };
    messages.push(message);
    shown({ message });

    return null;
  }

  function undone(change: number, ok: boolean) {
    const id = [...changes].find(([, candidate]) => candidate === change)?.[0];
    if (id) {
      stepStatus(id, ok ? StepStatus.Undone : StepStatus.Changed);
    }
  }

  function pause(on: boolean) {
    isPaused = on;
    post({ kind: ToView.AgentPause, paused: on });
  }

  const seen = (agents: AgentPresent[]) => void (present = agents);

  function replay() {
    const entries: AgentEntry[] = [...steps.map((step) => ({ step })), ...messages.map((message) => ({ message }))];
    const at = (entry: AgentEntry) => ('step' in entry ? entry.step.at : entry.message.at);
    entries.sort((a, b) => at(a) - at(b)).forEach(shown);
    if (present.length) {
      post({ kind: ToView.AgentPresence, agents: present });
    }
    if (isPaused) {
      post({ kind: ToView.AgentPause, paused: true });
    }
  }

  return { run, say, undone, pause, replay, seen, paused: () => isPaused, changeOf: (id: string) => changes.get(id) ?? null };
}

export type AgentLog = ReturnType<typeof agentLog>;
