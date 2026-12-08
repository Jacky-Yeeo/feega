import { Problem, RULES } from '../host/invite/invite-problems';
import { Result, Step, type Prepared, type StepReport } from '../host/invite/invite-types';

export const PREPARE_LIMIT_MS = 30_000;

export const KEYS_COPY = 'These keys are uploaded encrypted. Your client will never see them.';

export const STEP_LABEL: Record<Step, string> = {
  [Step.Project]: 'Project',
  [Step.Site]: 'Site address',
  [Step.Code]: 'Code',
  [Step.Github]: 'GitHub',
  [Step.Register]: 'Studio site',
  [Step.Keys]: 'View keys',
  [Step.Invite]: 'Invite'
};

export const RESULT_MARK: Record<Result, string> = {
  [Result.Done]: 'Done',
  [Result.Warn]: 'Check',
  [Result.Waiting]: 'Waiting',
  [Result.Failed]: 'Failed',
  [Result.Skipped]: 'Skipped'
};

const ORDER = Object.values(Step);

export function withStep(steps: StepReport[], next: StepReport): StepReport[] {
  const rest = steps.filter((one) => one.step !== next.step || one.who !== next.who);

  return [...rest, next].sort((a, b) => ORDER.indexOf(a.step) - ORDER.indexOf(b.step));
}

export const canSubmit = (input: { email: string; site: string }, prepared: Prepared): boolean => (input.email.trim() === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.email.trim())) && input.site.trim() !== '' && prepared.repo !== null;

export const NO_REPLY = RULES[Problem.Unreadable].message;

export const blockedBy = (prepared: Prepared): string | null => (prepared.repo === null ? RULES[Problem.NoRemote].message : null);
