import { describe, expect, it } from 'vitest';
import { PlanState, type Plan } from '$lib/server/cloud/plan';
import { cloudPortOf } from './cloud-port';
import type { Caller, ProjectInfo } from './ports';

const ORIGIN = 'https://oh.feega.app';
const caller: Caller = { userId: 'u1', orgIds: ['org1'], editOrgIds: ['org1'] };
const project: ProjectInfo = { id: 'p1', orgId: 'org1', name: 'Landing', repo: 'acme/landing', branch: 'main', lastEditedAt: null, lastEditedBy: null };

const plan = (state: PlanState): Plan => ({ state, editors: 1, seats: 0 });

const port = (facts: { role: string; plan: Plan } | null) => cloudPortOf({ origin: ORIGIN, factsOf: async () => facts as never });

describe('cloudPortOf', () => {
  it('links the project of a member on a plan that allows Cloud, on its branch', async () => {
    expect(await port({ role: 'developer', plan: plan(PlanState.SoloFree) }).link(project, caller)).toEqual({ ok: true, url: 'https://oh.feega.app/app/p/acme--landing?ref=main' });
  });

  it('defaults the branch to main', async () => {
    const link = await port({ role: 'owner', plan: plan(PlanState.TeamPaid) }).link({ ...project, branch: null }, caller);

    expect(link).toEqual({ ok: true, url: 'https://oh.feega.app/app/p/acme--landing?ref=main' });
  });

  it('refuses a team with several editors and no paid plan, to a member', async () => {
    const link = await port({ role: 'developer', plan: plan(PlanState.TeamUnpaid) }).link(project, caller);

    expect(link).toMatchObject({ ok: false, reason: expect.stringContaining('paid') });
  });

  it('lets the owner of an unpaid team open it, as the plan rules say', async () => {
    expect(await port({ role: 'owner', plan: plan(PlanState.TeamUnpaid) }).link(project, caller)).toMatchObject({ ok: true });
  });

  it('lets a viewer open it, read only, like the dashboard does', async () => {
    expect(await port({ role: 'viewer', plan: plan(PlanState.TeamUnpaid) }).link(project, caller)).toMatchObject({ ok: true });
  });

  it('says a project with no GitHub repo cannot open in Cloud', async () => {
    const link = await port({ role: 'owner', plan: plan(PlanState.SoloFree) }).link({ ...project, repo: null, branch: null }, caller);

    expect(link).toMatchObject({ ok: false, reason: expect.stringContaining('no GitHub repo') });
  });

  it('refuses a caller who is not a member of the project team', async () => {
    expect(await port(null).link(project, caller)).toMatchObject({ ok: false });
  });

  it('links a live session on the visitor page of the web app', () => {
    expect(port(null).liveLink('abcdefghij')).toBe('https://oh.feega.app/s/abcdefghij');
  });
});
