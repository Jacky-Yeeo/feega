import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: async () => 0 }));

import { PlanState, SANDBOX_ALLOWANCE } from './plan';

describe('the sandbox allowance of each plan', () => {
  it('names an allowance for every plan state', () => {
    expect(Object.keys(SANDBOX_ALLOWANCE).sort()).toEqual(Object.values(PlanState).sort());
  });

  it('keeps sandboxes for paid Cloud plans only', () => {
    const onPlan = Object.values(PlanState).filter((state) => SANDBOX_ALLOWANCE[state].onCloudPlan);

    expect(onPlan.sort()).toEqual([PlanState.Bypass, PlanState.TeamPaid]);
  });

  it('gives a paid Cloud plan more, and no wait for a new account', () => {
    const paid = SANDBOX_ALLOWANCE[PlanState.TeamPaid];
    const free = SANDBOX_ALLOWANCE[PlanState.SoloFree];

    expect(paid.skipsAccountAge).toBe(true);
    expect(paid.dailyHoursPerUser).toBeGreaterThan(free.dailyHoursPerUser);
    expect(paid.concurrentPerUser).toBeGreaterThan(free.concurrentPerUser);
    expect(paid.concurrentPerOrg).toBeGreaterThan(free.concurrentPerOrg);
  });
});
