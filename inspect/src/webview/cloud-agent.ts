import type { Source } from '../messages';

export enum AgentView {
  Setup = 'setup',
  Idle = 'idle',
  Working = 'working',
  Problem = 'problem'
}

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
  Changed = 'changed'
}

export enum Problem {
  NotSignedIn = 'not-signed-in',
  Asleep = 'asleep',
  NoEditRights = 'no-edit-rights',
  Paused = 'paused'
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

export type CloudAgent = {
  view: AgentView;
  connector: string;
  project: string;
  prompts: string[];
  steps: AgentStep[];
  messages: AgentMessage[];
  problem: Problem | null;
  paused: boolean;
};

export const AGENT_FLASH_SLOT = 'agent-flash';
export const AGENT_FLASH_MS = 1800;

export const CONNECTOR_NAME = 'Feega';
export const MCP_URL = 'https://oh.feega.app/mcp';
export const CONNECTORS_URL = 'https://claude.ai/customize/connectors';
export const CLAUDE_URL = 'https://claude.ai';

export const connectLink = (): string => `${CONNECTORS_URL}?modal=add-custom-connector&connectorName=${CONNECTOR_NAME}&connectorUrl=${encodeURIComponent(MCP_URL)}`;

export const NOT_CONNECTED: CloudAgent = { view: AgentView.Setup, connector: '', project: '', prompts: [], steps: [], messages: [], problem: null, paused: false };

export type ProblemCopy = { title: string; hint: string; action: string };

export const PROBLEMS: Record<Problem, ProblemCopy> = {
  [Problem.NotSignedIn]: { title: 'Connector added, not signed in', hint: 'Sign in to Feega so Claude can reach this project.', action: 'Sign in' },
  [Problem.Asleep]: { title: 'Project asleep, waking', hint: 'Claude retries on its own. About 6 seconds.', action: 'Wake now' },
  [Problem.NoEditRights]: { title: 'No edit rights here', hint: 'Ask the owner for edit access, or open a project you own.', action: 'Open projects' },
  [Problem.Paused]: { title: 'Agent paused', hint: 'Claude is refused until you resume.', action: 'Resume' }
};

export const CONFLICT_COPY = { title: 'Edited since', hint: 'Undo would overwrite your changes. Review them first.', action: 'Review in Changes' };

export const STEP_VERB: Record<StepKind, string> = {
  [StepKind.Read]: 'Read',
  [StepKind.Edit]: 'Edited',
  [StepKind.Run]: 'Ran',
  [StepKind.Server]: 'Restarted',
  [StepKind.Screenshot]: 'Screenshot'
};

export type TimelineItem = { at: number; step: AgentStep } | { at: number; message: AgentMessage };

export const timelineOf = (agent: CloudAgent): TimelineItem[] =>
  [...agent.steps.map((step) => ({ at: step.at, step })), ...agent.messages.map((message) => ({ at: message.at, message }))].sort((a, b) => a.at - b.at);

export const PROMISE = '€0 for AI. Use the Claude you already have.';

export const undoable = (step: AgentStep): boolean => step.kind === StepKind.Edit && step.status === StepStatus.Done;

export const working = (agent: CloudAgent): boolean => agent.steps.some((step) => step.status === StepStatus.Running);

export const clockOf = (at: number): string => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

export const lastStepFlash = (agent: CloudAgent): AgentStep | null => [...agent.steps].reverse().find((step) => step.flash && step.status === StepStatus.Done)?? null;

export const promptWithProject = (prompt: string, project: string): string => `${prompt} in my Feega project "${project}"`;

export const undone = (agent: CloudAgent, id: string, fileChanged: boolean): CloudAgent => ({
  ...agent,
  steps: agent.steps.map((step) => (step.id === id ? { ...step, status: fileChanged ? StepStatus.Changed : StepStatus.Undone } : step))
});

export const paused = (agent: CloudAgent, on: boolean): CloudAgent => ({ ...agent, paused: on, problem: on ? Problem.Paused : null });
