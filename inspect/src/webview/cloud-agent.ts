import type { AgentPresent } from '../../../packages/share-protocol/src/frame';
import { MessageKind, StepKind, StepStatus, type AgentEntry, type AgentMessage, type AgentStep } from '../agent-steps';

export { MessageKind, StepKind, StepStatus, type AgentMessage, type AgentStep };

export enum AgentView {
  Setup = 'setup',
  Idle = 'idle',
  Working = 'working',
  Problem = 'problem'
}

export enum Problem {
  NotSignedIn = 'not-signed-in',
  Asleep = 'asleep',
  NoEditRights = 'no-edit-rights',
  Paused = 'paused'
}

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

export type AgentFeed = { steps: AgentStep[]; messages: AgentMessage[]; present: AgentPresent[]; paused: boolean };

export const EMPTY_FEED: AgentFeed = { steps: [], messages: [], present: [], paused: false };

export const PROMPTS = ['Make the hero headline shorter and punchier', 'Change the main button to the brand orange', 'Tighten the space between the headline and the subtitle'];

export const LOCAL_AGENT_URL = 'https://docs.feega.app/more/connect-your-agent-via-mcp';
export const ACCOUNT_URL = 'https://oh.feega.app/app/settings/profile';

const upserted = (steps: AgentStep[], step: AgentStep): AgentStep[] => (steps.some((row) => row.id === step.id) ? steps.map((row) => (row.id === step.id ? step : row)) : [...steps, step]);

export function feedWith(feed: AgentFeed, entry: AgentEntry): AgentFeed {
  if ('step' in entry) {
    return { ...feed, steps: upserted(feed.steps, entry.step) };
  }

  return feed.messages.some((row) => row.id === entry.message.id) ? feed : { ...feed, messages: [...feed.messages, entry.message] };
}

const viewOf = (feed: AgentFeed): AgentView => {
  if (feed.steps.some((step) => step.status === StepStatus.Running)) {
    return AgentView.Working;
  }

  return feed.present.length || feed.steps.length || feed.messages.length ? AgentView.Idle : AgentView.Setup;
};

export const agentOf = (feed: AgentFeed, project: string): CloudAgent => ({
  view: viewOf(feed),
  connector: feed.present[0]?.name ?? '',
  project,
  prompts: PROMPTS,
  steps: feed.steps,
  messages: feed.messages,
  problem: feed.paused ? Problem.Paused : null,
  paused: feed.paused
});
