import { OrgAction, can, isOrgRole } from '../../../src/lib/org-roles';
import { AccountState } from '../messages';
import { Code, type HandoffFacts } from '../host/handoff-facts';
import { Role } from './content-chrome';

export enum Gate {
  Hidden = 'hidden',
  Open = 'open'
}

export enum Item {
  SignIn = 'sign-in',
  Setup = 'setup',
  Invite = 'invite',
  OpenStudio = 'open-studio'
}

export enum StudioState {
  Unknown = 'unknown',
  NotSetUp = 'not-set-up',
  WaitingForSnippet = 'waiting-for-snippet',
  Ready = 'ready'
}

export const STUDIO_LABEL: Record<StudioState, string> = {
  [StudioState.Unknown]: 'Sign in to check',
  [StudioState.NotSetUp]: 'Not set up',
  [StudioState.WaitingForSnippet]: 'Waiting for the snippet',
  [StudioState.Ready]: 'Ready'
};

export const STUDIO_HINT: Record<StudioState, string> = {
  [StudioState.Unknown]: 'Client Handoff needs a Feega account. Sign in to set it up and invite your client.',
  [StudioState.NotSetUp]: 'Set up registers the site, adds the Feega script and invites your client.',
  [StudioState.WaitingForSnippet]: 'The site is registered. Ship the script edits listed in Changes with your next deploy, or run setup again.',
  [StudioState.Ready]: 'Your client can edit the live site in Studio.'
};

export type MenuInput = { account: AccountState; visitor: Role; facts: HandoffFacts | null };

export type Menu = {
  site: string | null;
  studio: StudioState;
  note: string;
  items: Record<Item, Gate>;
};

type Context = { input: MenuInput; signedIn: boolean; studio: StudioState };

const allowed = (context: Context, action: OrgAction): boolean => {
  const role = context.input.facts?.role;

  return role === null || role === undefined || !isOrgRole(role) || can(role, action);
};

const manages = (context: Context): boolean => context.signedIn && context.input.visitor !== Role.Client && allowed(context, OrgAction.Invite);

const gate = (open: boolean): Gate => (open ? Gate.Open : Gate.Hidden);

const RULES: Record<Item, (context: Context) => Gate> = {
  [Item.SignIn]: (c) => gate(!c.signedIn),
  [Item.Setup]: (c) => gate(manages(c) && c.studio !== StudioState.Ready),
  [Item.Invite]: (c) => gate(manages(c) && c.studio === StudioState.Ready),
  [Item.OpenStudio]: (c) => gate(c.signedIn && c.studio !== StudioState.NotSetUp && allowed(c, OrgAction.UseStudio))
};

function studioOf(signedIn: boolean, facts: HandoffFacts | null): StudioState {
  if (!signedIn) {
    return StudioState.Unknown;
  }
  if (!facts?.studio) {
    return StudioState.NotSetUp;
  }

  return facts.code === Code.Installed ? StudioState.Ready : StudioState.WaitingForSnippet;
}

export function menuOf(input: MenuInput): Menu {
  const signedIn = input.account === AccountState.SignedIn;
  const studio = studioOf(signedIn, input.facts);
  const context: Context = { input, signedIn, studio };
  const items = Object.fromEntries(Object.values(Item).map((item) => [item, RULES[item](context)])) as Record<Item, Gate>;

  return { site: input.facts?.site ?? null, studio, note: STUDIO_HINT[studio], items };
}
