import { originOfAddress } from '../../../packages/site-text/src/address';
import { OrgAction, can, isOrgRole } from '../../../src/lib/org-roles';
import { AccountState } from '../messages';
import { Code, type HandoffFacts } from '../host/handoff-types';
import { Role } from './content-chrome';

export enum Gate {
  Hidden = 'hidden',
  Open = 'open'
}

export enum Item {
  SignIn = 'sign-in',
  Setup = 'setup',
  Invite = 'invite',
  OpenStudio = 'open-studio',
  Recheck = 'recheck',
  Rerun = 'rerun'
}

export enum StudioState {
  Unknown = 'unknown',
  NotSetUp = 'not-set-up',
  WaitingForSnippet = 'waiting-for-snippet',
  Ready = 'ready'
}

export const INTRO = "Let your client edit this site's text and images. No code, no access to your repo.";

export const ASK_ADMIN = 'Ask a team admin to hand this site off.';

export const STUDIO_LABEL: Record<StudioState, string> = {
  [StudioState.Unknown]: 'Signed out',
  [StudioState.NotSetUp]: 'Not set up',
  [StudioState.WaitingForSnippet]: 'Waiting for deploy',
  [StudioState.Ready]: 'Ready'
};

export const STUDIO_HINT: Record<StudioState, string> = {
  [StudioState.Unknown]: 'Sign in to hand this site off to a client.',
  [StudioState.NotSetUp]: '',
  [StudioState.WaitingForSnippet]: 'Almost there: deploy your site so the change goes live.',
  [StudioState.Ready]: 'Your client can edit this site'
};

export type Handoff = { site: string; emails: string; uploadKeys: boolean };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SEPARATORS = /[\s,;]+/;

export function parseEmails(raw: string): { valid: string[]; invalid: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const word of raw.split(SEPARATORS).filter(Boolean)) {
    const key = word.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    (EMAIL.test(word) ? valid : invalid).push(word);
  }

  return { valid, invalid };
}

const validSite = (site: string): boolean => originOfAddress(site) !== null;

type Target = Pick<Handoff, 'site' | 'emails'>;

export const canHandoff = (target: Target): boolean => validSite(target.site) && parseEmails(target.emails).invalid.length === 0;

export const canInvite = (target: Target): boolean => canHandoff(target) && parseEmails(target.emails).valid.length > 0;

export function submitLabel(emails: string): string {
  const count = parseEmails(emails).valid.length;
  if (count === 0) {
    return 'Set up Studio';
  }

  return count === 1 ? 'Hand off to client' : `Hand off to ${count} clients`;
}

export type MenuInput = { account: AccountState; visitor: Role; facts: HandoffFacts | null };

export type Menu = {
  site: string | null;
  studio: StudioState;
  note: string;
  items: Record<Item, Gate>;
  keyNames: string[];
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
  [Item.Setup]: (c) => gate(manages(c) && c.studio === StudioState.NotSetUp),
  [Item.Invite]: (c) => gate(manages(c) && c.studio === StudioState.Ready),
  [Item.Recheck]: (c) => gate(manages(c) && c.studio === StudioState.WaitingForSnippet),
  [Item.Rerun]: (c) => gate(manages(c) && c.studio === StudioState.WaitingForSnippet),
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

  const note = signedIn && !manages(context) ? ASK_ADMIN : STUDIO_HINT[studio];

  return { site: input.facts?.site ?? null, studio, note, items, keyNames: input.facts?.keyNames ?? [] };
}
