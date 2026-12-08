import { describe, expect, it } from 'vitest';
import { Result, Step, type Prepared } from '../host/invite/invite-run';
import { blockedBy, canSubmit, withStep } from './invite-view';

const prepared = (over: Partial<Prepared> = {}): Prepared => ({ repo: 'acme/site', branch: 'main', site: 'https://client.com', keyNames: [], ...over });

describe('withStep', () => {
  it('keeps the steps in flow order and replaces a step reported again', () => {
    const one = withStep([], { step: Step.Code, result: Result.Done, text: 'a' });
    const two = withStep(one, { step: Step.Project, result: Result.Done, text: 'b' });
    const three = withStep(two, { step: Step.Code, result: Result.Warn, text: 'c' });

    expect(three.map((s) => [s.step, s.result])).toEqual([[Step.Project, Result.Done], [Step.Code, Result.Warn]]);
  });
});

describe('withStep per person', () => {
  it('keeps one line for each invited email', () => {
    const one = withStep([], { step: Step.Invite, result: Result.Done, text: 'a', who: 'a@x.com' });
    const two = withStep(one, { step: Step.Invite, result: Result.Failed, text: 'b', who: 'b@x.com' });
    const three = withStep(two, { step: Step.Invite, result: Result.Done, text: 'c', who: 'b@x.com' });

    expect(three.map((s) => [s.who, s.result])).toEqual([['a@x.com', Result.Done], ['b@x.com', Result.Done]]);
  });
});

describe('canSubmit', () => {
  it('needs a valid email and a confirmed site, detected or typed', () => {
    expect(canSubmit({ email: 'bea@client.com', site: 'https://client.com' }, prepared())).toBe(true);
    expect(canSubmit({ email: 'nope', site: 'https://client.com' }, prepared())).toBe(false);
    expect(canSubmit({ email: 'bea@client.com', site: '' }, prepared())).toBe(false);
    expect(canSubmit({ email: 'bea@client.com', site: 'https://x.com' }, prepared({ site: null }))).toBe(true);
  });

  it('an empty email is allowed: the Studio is set up without an invite', () => {
    expect(canSubmit({ email: '', site: 'https://client.com' }, prepared())).toBe(true);
  });

  it('is closed without a GitHub remote', () => {
    expect(canSubmit({ email: 'bea@client.com', site: 'https://client.com' }, prepared({ repo: null }))).toBe(false);
  });
});

describe('blockedBy', () => {
  it('explains a missing remote and how to fix it', () => {
    expect(blockedBy(prepared({ repo: null }))).toContain('Push it to GitHub');
    expect(blockedBy(prepared())).toBeNull();
  });
});
