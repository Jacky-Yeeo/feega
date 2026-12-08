import type { TeamApi } from './content/team-mode';
import type { GithubApi } from './github-account';
import type { ProfileApi } from './onboarding-profile';
import type { InviteApi } from './invite/invite-api';

export const TEAM_PAGE_PATH = '/app/team';

export type Team = { id: string; name: string; slug: string; role: string; active: boolean };

export type TeamsApi = Partial<GithubApi> & Partial<ProfileApi> & {
  teamUrl: string;
  teams: () => Promise<Team[]>;
  chooseTeam: (orgId: string) => Promise<unknown>;
  invite?: InviteApi;
  siteEdit?: TeamApi;
};

export const teamPageUrl = (base: string): string => `${base}${TEAM_PAGE_PATH}`;
