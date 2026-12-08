import type { SupabaseClient } from '@supabase/supabase-js';
import { editsOf, fieldsOf } from '@feega/site-text/fields';
import type { Source } from '@feega/site-text/match';
import { Surface, type Editor } from '@feega/site-text/service';
import { DraftKind, DraftStatus, markAs, settleDrafts, type Change } from './drafts';
import { Http, readSources, writeEdits, type Reply } from './handlers';
import type { SiteHub } from './repo-port';
import type { Site } from './sites';

export enum Approval {
  Needed = 'needed',
  Granted = 'granted'
}

enum Way {
  Direct = 'direct',
  Approval = 'approval'
}

const WAY_OF: Record<DraftKind, Way> = {
  [DraftKind.Text]: Way.Direct,
  [DraftKind.Link]: Way.Direct,
  [DraftKind.Image]: Way.Approval,
  [DraftKind.Color]: Way.Approval,
  [DraftKind.Other]: Way.Approval
};

const NOTHING = 'There is nothing to publish';
const NOT_PUBLISHABLE = 'None of these changes can be published here yet';

export type Publisher = { db: SupabaseClient; hub: SiteHub | null; scope: Site & { orgId: string }; editor: Editor; surface?: Surface };

const answer = (status: Http, body: Record<string, unknown>): Reply => ({ status, body });

const wayOf = (change: Change, approval: Approval): Way => (approval === Approval.Granted ? Way.Direct : WAY_OF[change.kind]);

export async function publishChanges({ db, hub, scope, editor, surface = Surface.Studio }: Publisher, changes: Change[], approval: Approval = Approval.Needed): Promise<Reply> {
  if (changes.length === 0) {
    return answer(Http.BadRequest, { ok: false, error: NOTHING });
  }
  const waiting = changes.filter((change) => wayOf(change, approval) === Way.Approval);
  const direct = changes.filter((change) => wayOf(change, approval) === Way.Direct);
  if (direct.length === 0) {
    await markAs(db, scope, waiting, DraftStatus.Pending);

    return answer(Http.Ok, { ok: true, published: 0, pending: waiting.length, skipped: 0 });
  }

  const read = await readSources(hub, scope);
  if (read.status !== Http.Ok) {
    return read;
  }
  const originals = [...new Set(direct.map((change) => change.original))];
  const fields = fieldsOf(originals, read.body.files as Source[]);
  const texts = new Map(direct.map((change) => [change.original, change.text]));
  const placed = fields.filter((field) => field.places.length > 0);
  const drafts = Object.fromEntries(placed.map((field) => [field.id, texts.get(field.text)!]));
  const edits = editsOf(placed, drafts);
  if (edits.length === 0) {
    return answer(Http.Conflict, { ok: false, error: NOT_PUBLISHABLE, skipped: direct.length });
  }

  const written = await writeEdits(hub, scope, edits, editor, surface);
  if (written.status !== Http.Ok) {
    return written;
  }
  const published = direct.filter((change) => placed.some((field) => field.text === change.original));
  await settleDrafts(db, scope, editor.name, published);
  await markAs(db, scope, waiting, DraftStatus.Pending);

  return answer(Http.Ok, { ok: true, sha: written.body.sha, published: published.length, pending: waiting.length, skipped: direct.length - published.length });
}
