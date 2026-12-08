import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  seatCount: vi.fn(async (_customerId: string, _priceIds: string[]) => 0)
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: mocks.seatCount }));

import { fakeDb } from './testing/fake-db';
import { allows, CloudAction, PLAN_RULES, planOf, PlanRefusal, PlanState, planStateOf, refusalFor, paidSeats, cloudSeats, Who } from './plan';


const ORG = 'org-1';

const billedDb = () => fakeDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }] });

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
  mocks.env.STRIPE_PRICE_CLOUD_ANNUAL = 'price_a';
  mocks.seatCount.mockReset();
  mocks.seatCount.mockResolvedValue(0);
});

describe('cloudSeats', () => {
  it('is the quantity subscribed on the Cloud prices', async () => {
    mocks.seatCount.mockResolvedValue(3);

    expect(await cloudSeats(billedDb(), ORG)).toBe(3);
    expect(mocks.seatCount).toHaveBeenCalledWith('cus_1', ['price_m', 'price_a']);
  });

  it('is zero for an org with no Stripe customer', async () => {
    expect(await cloudSeats(fakeDb({ orgs: [{ id: ORG, stripe_customer_id: null }] }), ORG)).toBe(0);
    expect(mocks.seatCount).not.toHaveBeenCalled();
  });

  it('is unlimited for an allowlisted org without asking Stripe', async () => {
    mocks.env.CLOUD_ORG_IDS = `other, ${ORG}`;

    expect(await cloudSeats(billedDb(), ORG)).toBe(Infinity);
    expect(mocks.seatCount).not.toHaveBeenCalled();
  });

  it('is zero when no Cloud price is configured', async () => {
    delete mocks.env.STRIPE_PRICE_CLOUD_MONTHLY;
    delete mocks.env.STRIPE_PRICE_CLOUD_ANNUAL;

    expect(await cloudSeats(billedDb(), ORG)).toBe(0);
    expect(mocks.seatCount).not.toHaveBeenCalled();
  });
});

const members = (...roles: string[]) => roles.map((role, i) => ({ org_id: ORG, user_id: `u${i}`, role }));

const teamDb = (...roles: string[]) => fakeDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }], orgs_members: members(...roles) });

describe('planStateOf', () => {
  it.each([
    ['one editor alone is free', { bypass: false, editors: 1, seats: 0 }, PlanState.SoloFree],
    ['an org with no editor is free', { bypass: false, editors: 0, seats: 0 }, PlanState.SoloFree],
    ['two editors with no subscription must pay', { bypass: false, editors: 2, seats: 0 }, PlanState.TeamUnpaid],
    ['a subscription makes it a paid team', { bypass: false, editors: 2, seats: 2 }, PlanState.TeamPaid],
    ['a subscribed owner alone is a paid team', { bypass: false, editors: 1, seats: 1 }, PlanState.TeamPaid],
    ['the bypass list wins over everything', { bypass: true, editors: 5, seats: 0 }, PlanState.Bypass]
  ])('%s', (_name, input, state) => {
    expect(planStateOf(input)).toBe(state);
  });
});

describe('PLAN_RULES', () => {
  const owner = 'owner';
  const member = 'developer';

  it.each([
    [PlanState.SoloFree, CloudAction.UseCloud, owner, true],
    [PlanState.SoloFree, CloudAction.ShareLink, owner, false],
    [PlanState.SoloFree, CloudAction.ShareOrg, owner, false],
    [PlanState.SoloFree, CloudAction.AddEditor, owner, false],
    [PlanState.TeamUnpaid, CloudAction.UseCloud, owner, true],
    [PlanState.TeamUnpaid, CloudAction.UseCloud, member, false],
    [PlanState.TeamUnpaid, CloudAction.ShareLink, owner, false],
    [PlanState.TeamUnpaid, CloudAction.ShareLink, member, false],
    [PlanState.TeamUnpaid, CloudAction.ShareOrg, owner, false],
    [PlanState.TeamUnpaid, CloudAction.AddEditor, owner, false],
    [PlanState.TeamPaid, CloudAction.UseCloud, member, true],
    [PlanState.TeamPaid, CloudAction.ShareLink, member, true],
    [PlanState.TeamPaid, CloudAction.ShareOrg, member, true],
    [PlanState.TeamPaid, CloudAction.AddEditor, owner, true],
    [PlanState.TeamPaid, CloudAction.AddEditor, member, false],
    [PlanState.SoloFree, CloudAction.ClientPreview, owner, false],
    [PlanState.TeamUnpaid, CloudAction.ClientPreview, owner, false],
    [PlanState.TeamPaid, CloudAction.ClientPreview, member, true],
    [PlanState.Bypass, CloudAction.ClientPreview, member, true],
    [PlanState.Bypass, CloudAction.UseCloud, member, true],
    [PlanState.Bypass, CloudAction.ShareOrg, member, true],
    [PlanState.Bypass, CloudAction.AddEditor, member, true]
  ])('%s %s by %s is %s', (state, action, role, expected) => {
    expect(allows({ state, editors: 2, seats: 2 }, action, role as 'owner')).toBe(expected);
  });

  it('declares every action for every state', () => {
    for (const state of Object.values(PlanState)) {
      expect(Object.keys(PLAN_RULES[state]).sort()).toEqual(Object.values(CloudAction).sort());
    }
    expect(Object.values(Who)).toContain(PLAN_RULES[PlanState.SoloFree][CloudAction.UseCloud]);
  });
});

describe('refusalFor', () => {
  it('is nothing when the action is allowed', () => {
    expect(refusalFor({ state: PlanState.TeamPaid, editors: 2, seats: 2 }, CloudAction.ShareLink, 'developer')).toBeNull();
  });

  it.each([
    ['a solo free user', { state: PlanState.SoloFree, editors: 1, seats: 0 }, 'owner'],
    ['the owner of an unpaid team', { state: PlanState.TeamUnpaid, editors: 2, seats: 0 }, 'owner'],
    ['a member of an unpaid team', { state: PlanState.TeamUnpaid, editors: 2, seats: 0 }, 'developer']
  ])('asks for seats when %s shares a live link', (_name, plan, role) => {
    expect(refusalFor(plan, CloudAction.ShareLink, role as 'owner')).toBe(PlanRefusal.SeatsRequired);
  });

  it('asks for a team plan when org sharing is not allowed', () => {
    expect(refusalFor({ state: PlanState.SoloFree, editors: 1, seats: 0 }, CloudAction.ShareOrg, 'owner')).toBe(PlanRefusal.TeamRequired);
  });

  it('asks for Feega Cloud when a client preview is not allowed', () => {
    expect(refusalFor({ state: PlanState.SoloFree, editors: 1, seats: 0 }, CloudAction.ClientPreview, 'owner')).toBe(PlanRefusal.CloudRequired);
  });

  it('asks for seats when an unpaid team uses Cloud', () => {
    expect(refusalFor({ state: PlanState.TeamUnpaid, editors: 3, seats: 0 }, CloudAction.UseCloud, 'developer')).toBe(PlanRefusal.SeatsRequired);
  });
});

describe('planOf', () => {
  it('is solo free for an owner alone, without asking Stripe', async () => {
    const plan = await planOf(teamDb('owner'), ORG);

    expect(plan).toEqual({ state: PlanState.SoloFree, editors: 1, seats: 0 });
  });

  it('counts viewers as free', async () => {
    const plan = await planOf(teamDb('owner', 'viewer', 'viewer'), ORG);

    expect(plan.state).toBe(PlanState.SoloFree);
    expect(plan.editors).toBe(1);
  });

  it('is an unpaid team from the second editor on', async () => {
    const plan = await planOf(teamDb('owner', 'developer'), ORG);

    expect(plan).toEqual({ state: PlanState.TeamUnpaid, editors: 2, seats: 0 });
  });

  it('is a paid team while the subscription is active', async () => {
    mocks.seatCount.mockResolvedValue(2);

    const plan = await planOf(teamDb('owner', 'admin'), ORG);

    expect(plan).toEqual({ state: PlanState.TeamPaid, editors: 2, seats: 2 });
  });

  it('falls back to unpaid when the subscription is canceled or past due', async () => {
    mocks.seatCount.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    const db = teamDb('owner', 'admin');

    expect((await planOf(db, ORG)).state).toBe(PlanState.TeamPaid);
    expect((await planOf(db, ORG)).state).toBe(PlanState.TeamUnpaid);
  });

  it('lowers to solo free when the extra editors leave an unsubscribed org', async () => {
    const db = teamDb('owner', 'developer');
    expect((await planOf(db, ORG)).state).toBe(PlanState.TeamUnpaid);

    db.tables.orgs_members = members('owner');

    expect((await planOf(db, ORG)).state).toBe(PlanState.SoloFree);
  });

  it('is bypass for a listed org with unlimited seats', async () => {
    mocks.env.CLOUD_ORG_IDS = ORG;

    const plan = await planOf(teamDb('owner', 'developer', 'developer'), ORG);

    expect(plan.state).toBe(PlanState.Bypass);
    expect(paidSeats(plan)).toBe(Infinity);
  });
});

describe('paidSeats', () => {
  it('is the paid seats of a paid team and nothing otherwise', () => {
    expect(paidSeats({ state: PlanState.TeamPaid, editors: 2, seats: 3 })).toBe(3);
    expect(paidSeats({ state: PlanState.TeamUnpaid, editors: 2, seats: 0 })).toBe(0);
    expect(paidSeats({ state: PlanState.SoloFree, editors: 1, seats: 0 })).toBe(0);
  });
});
