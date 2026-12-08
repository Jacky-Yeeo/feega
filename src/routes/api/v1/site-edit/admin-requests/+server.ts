import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgRoleName } from '$lib/org-roles';
import { sendEmail } from '$lib/server/email';
import { openOrg } from '$lib/server/cli-auth';
import { listMembers } from '$lib/server/repos/orgs';
import { bodyOf, membershipsOf, refusal } from '$lib/server/site-edit/access';
import { Http } from '$lib/server/site-edit/handlers';
import { openRequests, requestGithub } from '$lib/server/site-edit/invite-flow';

const SUBJECT = 'Connect GitHub to Feega';
const ADMIN_ROLES: string[] = [OrgRoleName.Owner, OrgRoleName.Admin];

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user, orgId } = opened.call;
  const role = (await membershipsOf(supabase, user.id)).find((membership) => membership.orgId === orgId)?.role;
  const out = await openRequests(supabase, orgId, role ?? '');

  return json(out.body, { status: out.status });
};

export const POST: RequestHandler = async ({ request, url }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user, orgId } = opened.call;
  const role = (await membershipsOf(supabase, user.id)).find((membership) => membership.orgId === orgId)?.role;
  if (!role) {
    return refusal(Http.Forbidden, 'Not a member of this team');
  }
  const admins = async () => (await listMembers(supabase as never, orgId)).filter((member) => ADMIN_ROLES.includes(member.role)).map((member) => member.email);
  const mail = (to: string, text: string) => sendEmail({ to, subject: SUBJECT, text: `${text}\n${url.origin}/app/studios`, html: `<p>${text}</p><p><a href="${url.origin}/app/studios">Open Studios</a></p>` });
  const out = await requestGithub({ db: supabase, userId: user.id, orgId, role }, (await bodyOf(request)) ?? {}, { admins, mail });

  return json(out.body, { status: out.status });
};
