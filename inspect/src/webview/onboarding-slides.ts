import { OnboardingStep } from '../messages';
import { PixelIcon } from '@feega/pixel-icons/pixel';
import { AGENT_PROMPT, CLAUDE_CODE_COMMAND, PLUGIN_INSTALL_COMMAND, PLUGIN_MARKETPLACE_COMMAND, claudeConnectorLink } from '../../../packages/connect/src/connect';

export type CopyRow = { key: string; label: string; detail: string; text: string };
export type Slide = { step: OnboardingStep; icon: PixelIcon; title: string; body: string; more?: string; afterSignIn?: boolean };

export const MCP_COMMAND = 'claude mcp add feega -- npx -y feega mcp';
export const LOCAL_EMPTY = 'No coding agent found on this machine yet.';
export const LOCAL_LATER = 'You can connect more agents later from the chat picker.';
export const SKILL_COMMAND = 'npx skills add andreabuttarelli/feega';
export const SKILL_TITLE = 'Install the Feega skill';
export const SKILL_DETAIL = 'Lets your agent drive Feega';
export const FAQ_QUESTION = "How do I pass a UI element's references to my agent?";
export const FAQ_ANSWER = 'Right-click any element in the preview and choose Copy for agent. Paste it into your agent: it gets the file, the selector and the view.';
export const MCP_DOCS_URL = 'https://docs.feega.app/more/connect-your-agent-via-mcp/';

export const CLAUDE_CONNECTOR_LINK = claudeConnectorLink();
export const CLAUDE_ROWS: CopyRow[] = [
  { key: 'claude-code', label: 'Claude Code', detail: 'One command. You sign in in the browser', text: CLAUDE_CODE_COMMAND },
  { key: 'claude-plugin', label: 'Claude Code plugin', detail: 'The connector and the Feega skill', text: `${PLUGIN_MARKETPLACE_COMMAND}\n${PLUGIN_INSTALL_COMMAND}` },
  { key: 'any-agent', label: 'Any agent', detail: 'Paste this prompt', text: AGENT_PROMPT }
];

export const SLIDES: Slide[] = [
  {
    step: OnboardingStep.Welcome,
    icon: PixelIcon.Start,
    title: 'design in your codebase',
    body: 'Click any element of your running app and edit it visually. Every change is written to your code as a diff.'
  },
  {
    step: OnboardingStep.LocalAgents,
    icon: PixelIcon.Cursor,
    title: 'works side by side with your agents',
    body: "Feega's local chat runs on the coding agents installed here."
  },
  {
    step: OnboardingStep.Agents,
    icon: PixelIcon.Stack,
    title: 'connect Feega to your agents',
    body: 'Feega works with the coding agent you already use.'
  },
  {
    step: OnboardingStep.SignIn,
    icon: PixelIcon.SignIn,
    title: 'sign in',
    body: 'Sign in to share your projects and collaborate with your team. Optional.'
  },
  {
    step: OnboardingStep.Profile,
    icon: PixelIcon.Components,
    title: 'tell us about you',
    body: 'Two taps. We use them to show you the right place to start.',
    afterSignIn: true
  },
  {
    step: OnboardingStep.Team,
    icon: PixelIcon.Grid,
    title: 'invite your team',
    body: 'They get a month of Feega Cloud free when they join.',
    afterSignIn: true
  },
  {
    step: OnboardingStep.LiveShare,
    icon: PixelIcon.Share,
    title: 'design together, live',
    body: 'Click Share for a Live link. Teammates sign in, edit with you or just watch, and you see who is here as avatars next to Share.',
    more: 'Click an avatar to jump to that person\u2019s page and selection. Comment on any element. Live share is part of Feega Cloud.'
  },
  {
    step: OnboardingStep.Relay,
    icon: PixelIcon.Screens,
    title: 'open it on any device',
    body: 'Your Live link runs through the Feega relay, so it opens on a phone or any browser without deploying anything.',
    more: 'Guests can watch with Not now, no account needed.'
  },
  {
    step: OnboardingStep.Support,
    icon: PixelIcon.Support,
    title: 'help a free, open-source project',
    body: 'Optional. Each one is a small way to keep Feega going.'
  }
];

export enum Surface {
  Editor = 'editor',
  Desktop = 'desktop'
}

type SurfaceRule = { steps: OnboardingStep[]; copy: Partial<Record<OnboardingStep, Partial<Slide>>> };

const SURFACES: Record<Surface, SurfaceRule> = {
  [Surface.Editor]: { steps: SLIDES.map((slide) => slide.step), copy: {} },
  [Surface.Desktop]: {
    steps: [OnboardingStep.Welcome, OnboardingStep.LocalAgents, OnboardingStep.LiveShare, OnboardingStep.Relay, OnboardingStep.SignIn, OnboardingStep.Support],
    copy: {
      [OnboardingStep.Welcome]: { title: 'design in your codebase', body: 'Select an element in your running app, edit it, and the change lands in your code as a diff.' },
      [OnboardingStep.LocalAgents]: { title: 'your coding agents are already here', body: 'Feega finds the agents installed on this Mac and chats with them. Nothing to connect.' },
      [OnboardingStep.LiveShare]: { body: 'Click Share in the editor for a Live link. Teammates edit with you or just watch, and you see who is here.' }
    }
  }
};

export const slidesFor = (surface: Surface): Slide[] => {
  const { steps, copy } = SURFACES[surface];
  return steps.map((step) => ({ ...SLIDES.find((slide) => slide.step === step)!, ...copy[step] }));
};

export const PEERS = [
  { name: 'Sara', side: 'left' },
  { name: 'Luca', side: 'right' }
];

export const slidesShown = (signedInPending: boolean): Slide[] => SLIDES.filter((slide) => !slide.afterSignIn || signedInPending);

export const slideIndexOf = (step: OnboardingStep): number => SLIDES.findIndex((slide) => slide.step === step);
