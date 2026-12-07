import { describe, expect, it } from 'vitest';
import { Denial, ELIGIBILITY, Takeover, gateOf, swapOf, type Facts, type Rival } from './abuse';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const FREE = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: true };
const PAID = { concurrentPerUser: 2, concurrentPerOrg: 5, dailyHoursPerUser: 12, skipsAccountAge: true, onCloudPlan: true };

const facts = (over: Partial<Facts> = {}): Facts => ({
  account: { emailConfirmed: true, createdAtMs: NOW - 48 * HOUR },
  allowance: FREE,
  userId: 'ada',
  orgId: 'org',
  live: [],
  sessions: [],
  paused: false,
  nowMs: NOW,
  ...over
});

describe('the gate before a sandbox opens', () => {
  it('opens for a confirmed account older than the minimum age', () => {
    expect(gateOf(facts())).toEqual({ open: true });
  });

  it('refuses an org without a Cloud plan before anything else', () => {
    expect(gateOf(facts({ allowance: { ...FREE, onCloudPlan: false }, account: { emailConfirmed: false, createdAtMs: NOW } }))).toEqual({ open: false, why: Denial.NeedsPlan, retryAtMs: null });
  });

  it('refuses an unconfirmed email with no retry time', () => {
    expect(gateOf(facts({ account: { emailConfirmed: false, createdAtMs: NOW - 48 * HOUR } }))).toEqual({ open: false, why: Denial.EmailUnconfirmed, retryAtMs: null });
  });

  it('refuses a new free account until it is old enough', () => {
    const createdAtMs = NOW - 2 * HOUR;

    expect(gateOf(facts({ account: { emailConfirmed: true, createdAtMs } }))).toEqual({ open: false, why: Denial.AccountTooNew, retryAtMs: createdAtMs + ELIGIBILITY.minAccountAgeMs });
  });

  it('opens a new account right away on a paid plan', () => {
    expect(gateOf(facts({ allowance: PAID, account: { emailConfirmed: true, createdAtMs: NOW - HOUR } }))).toEqual({ open: true });
  });

  it('refuses a paused user or org', () => {
    expect(gateOf(facts({ paused: true }))).toEqual({ open: false, why: Denial.Paused, retryAtMs: null });
  });

  it('refuses a second live sandbox of the same user', () => {
    expect(gateOf(facts({ live: [{ createdBy: 'ada', orgId: 'org' }] }))).toMatchObject({ open: false, why: Denial.LimitConcurrent });
  });

  it('refuses a third live sandbox in the org', () => {
    const live = [
      { createdBy: 'bob', orgId: 'org' },
      { createdBy: 'eve', orgId: 'org' }
    ];

    expect(gateOf(facts({ live }))).toMatchObject({ open: false, why: Denial.LimitConcurrent });
  });

  it('ignores live sandboxes of other users and orgs', () => {
    expect(
      gateOf(
        facts({
          live: [
            { createdBy: 'bob', orgId: 'org' },
            { createdBy: 'eve', orgId: 'other' }
          ]
        })
      )
    ).toEqual({ open: true });
  });

  it('allows more concurrent sandboxes on a paid plan', () => {
    expect(gateOf(facts({ allowance: PAID, live: [{ createdBy: 'ada', orgId: 'org' }] }))).toEqual({ open: true });
  });

  it('refuses when the hours of the last day reach the allowance, and says when it frees up', () => {
    const sessions = [
      { startedAtMs: NOW - 20 * HOUR, stoppedAtMs: NOW - 17 * HOUR },
      { startedAtMs: NOW - 5 * HOUR, stoppedAtMs: NOW - 4 * HOUR }
    ];

    expect(gateOf(facts({ sessions }))).toEqual({ open: false, why: Denial.LimitDaily, retryAtMs: NOW - 20 * HOUR + 24 * HOUR });
  });

  it('counts a session still running up to now', () => {
    expect(gateOf(facts({ sessions: [{ startedAtMs: NOW - 5 * HOUR, stoppedAtMs: null }] }))).toMatchObject({ open: false, why: Denial.LimitDaily });
  });

  it('counts only the part of a session inside the last day', () => {
    const sessions = [{ startedAtMs: NOW - 25 * HOUR, stoppedAtMs: NOW - 22 * HOUR }];

    expect(gateOf(facts({ sessions }))).toEqual({ open: true });
  });

  it('opens when the day total is just under the allowance', () => {
    expect(gateOf(facts({ sessions: [{ startedAtMs: NOW - 10 * HOUR, stoppedAtMs: NOW - 6.5 * HOUR }] }))).toEqual({ open: true });
  });

  it('names the first rule that fails: eligibility before pause before limits', () => {
    const live = [{ createdBy: 'ada', orgId: 'org' }];

    expect(gateOf(facts({ paused: true, live, account: { emailConfirmed: false, createdAtMs: NOW } }))).toMatchObject({ why: Denial.EmailUnconfirmed });
    expect(gateOf(facts({ paused: true, live }))).toMatchObject({ why: Denial.Paused });
  });
});

const rival = (over: Partial<Rival> = {}): Rival => ({ id: 'r1', projectId: 'p1', startedAtMs: NOW - HOUR, visitors: 0, ...over });
const mine = { createdBy: 'ada', orgId: 'org' };

describe('what to do with a sandbox that blocks the next one', () => {
  it('stops the user own sandbox when nobody else is in it', () => {
    expect(swapOf(facts({ live: [mine] }), [rival()])).toEqual({ takeover: Takeover.Stop, rival: rival() });
  });

  it('asks before stopping one that has visitors', () => {
    const busy = rival({ visitors: 2 });

    expect(swapOf(facts({ live: [mine] }), [busy])).toEqual({ takeover: Takeover.Ask, rival: busy });
  });

  it('stops the oldest of the ones nobody is in', () => {
    const old = rival({ id: 'old', startedAtMs: NOW - 5 * HOUR });
    const recent = rival({ id: 'new', startedAtMs: NOW - HOUR });

    expect(swapOf(facts({ allowance: PAID, live: [mine, mine] }), [recent, old])).toMatchObject({ takeover: Takeover.Stop, rival: { id: 'old' } });
  });

  it('stops the empty one rather than asking about a busier older one', () => {
    const busyOld = rival({ id: 'busy', startedAtMs: NOW - 5 * HOUR, visitors: 1 });
    const emptyNew = rival({ id: 'empty', startedAtMs: NOW - HOUR });

    expect(swapOf(facts({ allowance: PAID, live: [mine, mine] }), [busyOld, emptyNew])).toMatchObject({ takeover: Takeover.Stop, rival: { id: 'empty' } });
  });

  it('refuses when the gate would still be closed with the rival gone', () => {
    const refusals = [facts({ live: [mine], paused: true }), facts({ live: [mine], account: { emailConfirmed: false, createdAtMs: NOW - 48 * HOUR } })];

    for (const closed of refusals) {
      expect(swapOf(closed, [rival()])).toEqual({ takeover: Takeover.Refuse });
    }
  });

  it('refuses when the org is full of other people sandboxes', () => {
    const live = [mine, { createdBy: 'bob', orgId: 'org' }, { createdBy: 'eve', orgId: 'org' }];

    expect(swapOf(facts({ live }), [rival()])).toEqual({ takeover: Takeover.Refuse });
  });

  it('refuses when the user has no sandbox of their own to stop', () => {
    expect(swapOf(facts({ live: [{ createdBy: 'bob', orgId: 'org' }] }), [])).toEqual({ takeover: Takeover.Refuse });
  });
});
