export enum Step {
  Project = 'project',
  Site = 'site',
  Code = 'code',
  Github = 'github',
  Register = 'register',
  Keys = 'keys',
  Invite = 'invite'
}

export enum Result {
  Done = 'done',
  Warn = 'warn',
  Waiting = 'waiting',
  Failed = 'failed',
  Skipped = 'skipped'
}

export type StepReport = { step: Step; result: Result; text: string; who?: string };

export type Prepared = { repo: string | null; branch: string; site: string | null; keyNames: string[] };
