import { emailsOf, type StartCard } from '../../../src/lib/onboarding/profile';
import { OrgRoleName, type OrgRole } from '../../../src/lib/org-roles';

export type ProfileView = { pending: boolean; orgId: string; canInvite: boolean; roles: OrgRole[]; start: StartCard; max: number };

export type InviteResult = { email: string; ok: boolean; message?: string };

export type AnswerInput = { role: string; audience: string; other?: string };

export type ProfileApi = {
  onboarding: () => Promise<ProfileView>;
  answerOnboarding: (input: AnswerInput) => Promise<ProfileView>;
  skipOnboarding: () => Promise<ProfileView>;
  inviteTeam: (orgId: string, email: string, role: string) => Promise<InviteResult>;
};

export type ProfileHostDeps = {
  api: Partial<ProfileApi> | undefined;
  signedIn: () => Promise<boolean>;
  shown: (view: ProfileView | null) => unknown;
  invited: (results: InviteResult[]) => unknown;
};

export function profileHost({ api, signedIn, shown, invited }: ProfileHostDeps) {
  let current: ProfileView | null = null;

  async function show(): Promise<void> {
    current = !api?.onboarding || !(await signedIn()) ? null : await api.onboarding().catch(() => null);
    await shown(current);
  }

  async function answer(input: AnswerInput): Promise<void> {
    current = (await api?.answerOnboarding?.({ role: input.role, audience: input.audience, other: input.other }).catch(() => null)) ?? current;
    await shown(current);
  }

  async function skip(): Promise<void> {
    current = (await api?.skipOnboarding?.().catch(() => null)) ?? current;
    await shown(current);
  }

  async function invite(input: { emails: string; role: string }): Promise<void> {
    if (!current?.canInvite || !api?.inviteTeam) {
      return;
    }

    const role = current.roles.find((candidate) => candidate === input.role) ?? OrgRoleName.Developer;
    const results: InviteResult[] = [];
    for (const email of emailsOf(input.emails)) {
      results.push(await api.inviteTeam(current.orgId, email, role).catch((e: Error) => ({ email, ok: false, message: e.message })));
    }

    await invited(results);
  }

  return { show, answer, skip, invite };
}
