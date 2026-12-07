import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { addComment, CommentCheck, listComments, readCommentInput } from '$lib/server/cloud/comments';
import { bodyOf, Http, HostRoute, openMemberCall, reject } from '$lib/server/cloud/access';
import { revisionIn } from '$lib/server/cloud/revisions';
import { namesOf, roleIn, type SessionRow } from '$lib/server/cloud/sessions';
import { GUEST_PREFIX } from '$lib/server/cloud/guest';
import type { SupabaseClient } from '@supabase/supabase-js';

const OPEN_FLAG = '1';
const UNKNOWN_AUTHOR = 'Someone';

type Author = { id: string; name: string };

async function authorOf(db: SupabaseClient, session: SessionRow, caller: { id: string; hosts: boolean }, named: unknown): Promise<Author | Response> {
  const id = typeof named === 'string' && named ? named : caller.id;
  const name = (await namesOf(db, [id])).get(id);
  if (id === caller.id) {
    return { id, name: name ?? UNKNOWN_AUTHOR };
  }
  if (!caller.hosts) {
    return reject('not_host', Http.Forbidden);
  }
  if (id.startsWith(GUEST_PREFIX) || !name || !(await roleIn(db, session, id))) {
    return reject('author_not_in_session', Http.Forbidden);
  }

  return { id, name };
}

export const GET: RequestHandler = async ({ request, params, url }) => {
  const opened = await openMemberCall(request, params.id, HostRoute.Comments);
  if (opened instanceof Response) {
    return opened;
  }

  const comments = await listComments(opened.db, opened.session.id, url.searchParams.get('open') === OPEN_FLAG);

  return json({ comments });
};

export const POST: RequestHandler = async ({ request, params }) => {
  const opened = await openMemberCall(request, params.id, HostRoute.Comments);
  if (opened instanceof Response) {
    return opened;
  }

  const body = await bodyOf(request);
  const read = readCommentInput(body);
  if (read.check !== CommentCheck.Valid) {
    return reject(read.check, Http.BadRequest);
  }

  const { db, session, user, role } = opened;
  if (read.input.revisionId && !(await revisionIn(db, session.id, read.input.revisionId))) {
    return reject('revision_not_found', Http.NotFound);
  }

  const author = await authorOf(db, session, { id: user.id, hosts: role === 'host' }, body.as);
  if (author instanceof Response) {
    return author;
  }

  const comment = await addComment(db, session, author, read.input);

  return json(comment, { status: Http.Created });
};
