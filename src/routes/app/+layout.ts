import { redirect } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';
import { OrgRoleName } from '$lib/org-roles';
import { loadBootstrap } from '$lib/dashboard/api';

export const ssr = false;

const SEE_OTHER = 303;
const STUDIO_PATH = '/studio';

export const load: LayoutLoad = async ({ depends }) => {
  const { shell } = await loadBootstrap(depends);
  if (shell.org.role === OrgRoleName.ContentEditor) {
    throw redirect(SEE_OTHER, STUDIO_PATH);
  }

  return shell;
};
