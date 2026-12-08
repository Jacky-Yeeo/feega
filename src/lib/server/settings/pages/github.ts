import type { SettingsEvent } from '../event';
import type { Db } from '$lib/server/db/client';
import type { OrgRole } from '$lib/org-roles';
import { githubStatusOf } from '$lib/github-account/status';
import { githubApp } from '$lib/server/cloud-vm/config';
import { githubStatusFor } from '$lib/server/github-account/status';

export const load = async ({ locals, parent }: SettingsEvent) => {
  const { user } = await locals.safeGetSession();
  if (!user) {
    return { ...githubStatusOf(githubApp(), null), canManage: false };
  }

  const { org } = await parent();

  return githubStatusFor((await locals.db()) as Db, org.id, org.role as OrgRole);
};
