import type { Source } from './messages';

export enum StepKind {
  Read = 'read',
  Edit = 'edit',
  Run = 'run',
  Server = 'server',
  Screenshot = 'screenshot'
}

export enum StepStatus {
  Running = 'running',
  Done = 'done',
  Undone = 'undone',
  Changed = 'changed',
  Failed = 'failed'
}

export type AgentStep = {
  id: string;
  kind: StepKind;
  label: string;
  at: number;
  status: StepStatus;
  added?: number;
  removed?: number;
  flash?: Source;
};

export enum MessageKind {
  Note = 'note',
  Question = 'question',
  Done = 'done'
}

export type AgentMessage = { id: string; kind: MessageKind; text: string; at: number };

export type AgentEntry = { step: AgentStep } | { message: AgentMessage };
