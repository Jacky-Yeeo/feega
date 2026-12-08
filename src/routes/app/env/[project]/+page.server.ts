import type { SupabaseClient } from '@supabase/supabase-js';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { can, OrgAction } from '$lib/org-roles';
import { orgRoleOf } from '$lib/server/cloud/access';
import { envPathOf, repoOfSlug } from '$lib/projects/paths';
import { isProjectId } from '$lib/server/projects/validate';
import { loginPathFor } from '$lib/return-path';

const SEE_OTHER = 303;
const NOT_FOUND = 404;

async function pathOfRepoSlug(client: SupabaseClient, slug: string): Promise<string> {
  const repo = repoOfSlug(slug);
  const { data } = repo ? await client.from('team_projects').select('id').eq('repo', repo).limit(1).maybeSingle() : { data: null };
  const id = (data as { id: string } | null)?.id;
  if (!id) {
    throw error(NOT_FOUND, 'Project not found');
  }

  return envPathOf(id);
}

export const load: PageServerLoad = async ({ params, url, locals: { safeGetSession, db } }) => {
  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    throw redirect(SEE_OTHER, loginPathFor(url));
  }
  if (!isProjectId(params.project)) {
    throw redirect(SEE_OTHER, await pathOfRepoSlug(client as never, params.project));
  }

  const { data } = await client.from('team_projects').select('id, org_id, name').eq('id', params.project).maybeSingle();
  const row = data as { id: string; org_id: string; name: string } | null;
  const role = row ? await orgRoleOf(client as never, row.org_id, user.id) : null;
  if (!row || !role) {
    throw error(NOT_FOUND, 'Project not found');
  }

  return { project: row.id, name: row.name, editor: can(role, OrgAction.ManageSecrets) };
};
