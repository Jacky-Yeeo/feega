export enum Problem {
  Unreachable = 'unreachable',
  NotAvailable = 'not-available',
  SignedOut = 'signed-out',
  NoRemote = 'no-remote',
  NoAccountApi = 'no-account-api',
  Unreadable = 'unreadable'
}

export enum Action {
  None = 'none',
  Retry = 'retry',
  SignIn = 'sign-in'
}

export type Account = { ok: true; role: string } | { ok: false; message: string; action: Action };

export type ProblemView = { message: string; action: Action };

export const RULES: Record<Problem, ProblemView> = {
  [Problem.Unreachable]: { message: "Can't reach Feega right now. Your project is fine. Try again in a moment.", action: Action.Retry },
  [Problem.NotAvailable]: { message: "Client invites aren't available on this Feega server yet.", action: Action.None },
  [Problem.SignedOut]: { message: 'Sign in to invite a client', action: Action.SignIn },
  [Problem.NoRemote]: { message: 'This project has no GitHub remote. Push it to GitHub, then open Invite client again.', action: Action.None },
  [Problem.NoAccountApi]: { message: "This editor can't reach Feega. Update the extension and try again.", action: Action.None },
  [Problem.Unreadable]: { message: "Can't read this project. Reload the window and try again.", action: Action.Retry }
};

export class InviteProblem extends Error {
  constructor(readonly problem: Problem) {
    super(RULES[problem].message);
  }
}

export const failed = (problem: Problem): Account => ({ ok: false, ...RULES[problem] });

export const problemOf = (error: unknown): Problem => (error instanceof InviteProblem ? error.problem : Problem.Unreachable);
