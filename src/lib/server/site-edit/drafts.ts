import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Site } from './sites';

export enum DraftKind {
  Text = 'text',
  Link = 'link',
  Image = 'image',
  Color = 'color',
  Other = 'other'
}

export enum DraftStatus {
  Draft = 'draft',
  Pending = 'pending',
  Published = 'published'
}

export type Draft = { route: string; key: string; kind: DraftKind; status: DraftStatus; original: string; text: string; by: string; at: string };

export type Change = Pick<Draft, 'route' | 'original' | 'text' | 'kind'>;

export type DraftWho = { userId: string; name: string };

type Scope = Site & { orgId: string };

const TABLE = 'site_drafts';
const COLUMNS = 'route, field_key, kind, status, original, text, updated_by_name, updated_at';
const MAX_DRAFTS = 5000;
const KEY_CHARS = 32;

type Row = { route: string; field_key: string; kind: DraftKind; status: DraftStatus; original: string; text: string; updated_by_name: string; updated_at: string };

export const keyOf = (original: string): string => createHash('sha256').update(original).digest('hex').slice(0, KEY_CHARS);

const draftOf = (row: Row): Draft => ({ route: row.route, key: row.field_key, kind: row.kind, status: row.status, original: row.original, text: row.text, by: row.updated_by_name, at: row.updated_at });

const failed = (what: string, message: string) => new Error(`drafts ${what}: ${message}`);

export async function draftsOf(db: SupabaseClient, scope: Scope): Promise<Draft[]> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq('org_id', scope.orgId).eq('origin', scope.origin).order('updated_at', { ascending: false }).limit(MAX_DRAFTS);
  if (error) {
    throw failed('list', error.message);
  }

  return ((data ?? []) as Row[]).map(draftOf);
}

export async function saveDraft(db: SupabaseClient, scope: Scope, who: DraftWho, change: Change): Promise<void> {
  const match = db.from(TABLE).delete().eq('org_id', scope.orgId).eq('origin', scope.origin).eq('route', change.route).eq('field_key', keyOf(change.original));
  if (change.text === change.original) {
    const { error } = await match;
    if (error) {
      throw failed('clear', error.message);
    }

    return;
  }
  const row = { org_id: scope.orgId, origin: scope.origin, route: change.route, field_key: keyOf(change.original), kind: change.kind, status: DraftStatus.Draft, original: change.original, text: change.text, updated_by: who.userId, updated_by_name: who.name, updated_at: new Date().toISOString() };
  const { error } = await db.from(TABLE).upsert(row, { onConflict: 'org_id,origin,route,field_key' });
  if (error) {
    throw failed('save', error.message);
  }
}

export async function settleDrafts(db: SupabaseClient, scope: Scope, publisher: string, changes: Change[]): Promise<void> {
  for (const change of changes) {
    const { error } = await db.from(TABLE).update({ status: DraftStatus.Published, updated_by_name: publisher, updated_at: new Date().toISOString() }).eq('org_id', scope.orgId).eq('origin', scope.origin).eq('route', change.route).eq('field_key', keyOf(change.original)).eq('text', change.text);
    if (error) {
      throw failed('settle', error.message);
    }
  }
}

export async function markAs(db: SupabaseClient, scope: Scope, changes: Change[], status: DraftStatus): Promise<void> {
  for (const change of changes) {
    const { error } = await db.from(TABLE).update({ status }).eq('org_id', scope.orgId).eq('origin', scope.origin).eq('route', change.route).eq('field_key', keyOf(change.original));
    if (error) {
      throw failed('pending', error.message);
    }
  }
}
