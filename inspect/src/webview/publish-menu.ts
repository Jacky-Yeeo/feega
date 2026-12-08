import { OrgAction, can, isOrgRole } from '../../../src/lib/org-roles';
import { AccountState } from '../messages';
import type { PublishFacts } from '../host/publish-facts';
import { Role } from './content-chrome';

export enum Gate {
  Hidden = 'hidden',
  Locked = 'locked',
  Open = 'open'
}

export enum Item {
  SignIn = 'sign-in',
  Publish = 'publish',
  Invite = 'invite',
  OpenStudio = 'open-studio'
}

export type MenuInput = { account: AccountState; visitor: Role; facts: PublishFacts | null; pending: number };

type Verdict = { gate: Gate; reason: string | null };

export type Menu = {
  site: string | null;
  registered: boolean;
  pending: number;
  note: string | null;
  items: Record<Item, Verdict>;
};

const HIDDEN: Verdict = { gate: Gate.Hidden, reason: null };
const OPEN: Verdict = { gate: Gate.Open, reason: null };
const locked = (reason: string): Verdict => ({ gate: Gate.Locked, reason });

export const SIGN_IN_NOTE = 'Publishing needs a Feega account. Sign in to publish changes and invite your client.';
export const NOTHING_PENDING = 'Nothing to publish';
export const NOT_A_STUDIO = 'Invite a client first to make this site a Studio';

type Context = { input: MenuInput; signedIn: boolean; registered: boolean };

const allowed = (context: Context, action: OrgAction): boolean => {
  const role = context.input.facts?.role;

  return role === null || role === undefined || !isOrgRole(role) || can(role, action);
};

const RULES: Record<Item, (context: Context) => Verdict> = {
  [Item.SignIn]: (c) => (c.signedIn ? HIDDEN : OPEN),
  [Item.Publish]: (c) => {
    if (!c.signedIn || !allowed(c, OrgAction.UseStudio)) {
      return HIDDEN;
    }
    if (!c.registered) {
      return locked(NOT_A_STUDIO);
    }

    return c.input.pending > 0 ? OPEN : locked(NOTHING_PENDING);
  },
  [Item.Invite]: (c) => (c.signedIn && c.input.visitor !== Role.Client && allowed(c, OrgAction.Invite) ? OPEN : HIDDEN),
  [Item.OpenStudio]: (c) => (c.signedIn && c.registered && allowed(c, OrgAction.UseStudio) ? OPEN : HIDDEN)
};

export function menuOf(input: MenuInput): Menu {
  const signedIn = input.account === AccountState.SignedIn;
  const context: Context = { input, signedIn, registered: Boolean(input.facts?.studio) };
  const items = Object.fromEntries(Object.values(Item).map((item) => [item, RULES[item](context)])) as Record<Item, Verdict>;

  return { site: input.facts?.site ?? null, registered: context.registered, pending: input.pending, note: signedIn ? null : SIGN_IN_NOTE, items };
}
