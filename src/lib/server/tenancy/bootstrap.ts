import { CREDITS_PER_USD_GRANT } from '$lib/credit-ladder';
import { randomBytes } from 'node:crypto';
import type { Db } from '$lib/server/db/client';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { hashInviteToken, inviteStatus, LINK_INVITE_EMAIL } from '$lib/server/repos/invites';
import type { OrgRole } from '$lib/server/repos/orgs';
import { assertFreeOrgLimit } from '$lib/server/tenancy/free-org-limit';
import { OrgRoleName } from '$lib/org-roles';
import { needsSeat } from '$lib/server/team/seats';
import { markAccepted } from '$lib/server/referrals/referrals';
import { orgIdentify } from '$lib/server/core-usage';

const FREE_PLAN = 'free';
import { editorSeatGate, SeatGate, SeatSync, syncedOrLogged } from '$lib/server/team/seat-billing';
import { tellOwnerOfSeat } from '$lib/server/team/seat-mail';
import { isBypassOrg } from '$lib/server/cloud/plan';

/**
 * I DUE MOMENTI IN CUI L'APPARTENENZA STA NASCENDO.
 *
 * `auth_org_ids()` legge `orgs_members`. Prima che quella riga esista, la policy non protegge:
 * rifiuta — e rifiuta proprio la scrittura che la creerebbe. È l'unico caso in cui la RLS non
 * può funzionare per costruzione, e vale due volte:
 *
 *   prima org      l'utente non è in nessuna org: nessuno può inserire la sua
 *   invito         l'utente non è ANCORA in quell'org: la policy gli nasconde il proprio invito
 *
 * Entrambe passano dalla service role, ed entrambe hanno la loro riga nel registro. Il criterio
 * che le tiene oneste: nessuna delle due accetta un `org_id` da chi chiama. La prima lo crea, la
 * seconda lo LEGGE dall'invito trovato per impronta del token.
 */
const SLUG_SUFFIX_BYTES = 4;
const MAX_SLUG_STEM = 40;

const use = (path: string) => {
  const entry = SERVICE_ROLE_USES.find((u) => u.path.startsWith(path));
  if (!entry) {
    throw new Error(`uso della service role non dichiarato nel registro: ${path}`);
  }
  return entry;
};

/**
 * Lo slug è unico sulla tabella, e il nome non lo è: due «Acme» collidono al secondo. Il suffisso
 * casuale toglie la collisione senza un giro di lettura-poi-scrittura, che fra due richieste
 * simultanee non la toglierebbe comunque.
 */
export function orgSlugFrom(name: string): string {
  const stem = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_STEM);

  return `${stem || 'org'}-${randomBytes(SLUG_SUFFIX_BYTES).toString('hex')}`;
}

export type FirstOrg = { orgId: string; slug: string; role: OrgRole };

/**
 * La org e il suo primo membro, o nessuna delle due.
 *
 * Postgres non offre una transazione attraverso due chiamate PostgREST, quindi la atomicità la
 * fa il rollback esplicito: una org senza membri è invisibile a chiunque — `auth_org_ids()` non
 * la contiene mai — e resterebbe lì per sempre occupando il suo slug unico.
 */
export async function createFirstOrgWith(db: Db, input: { userId: string; name: string }): Promise<FirstOrg> {
  const slug = orgSlugFrom(input.name);

  const { data: org, error: orgError } = await db
    .from('orgs')
    .insert({ name: input.name, slug })
    .select('id, slug')
    .single();

  if (orgError) {
    throw orgError;
  }

  // Una org appena creata non ha mai incassato niente: è per costruzione dentro il limite
  // gratuito — il controllo qui esiste per la stessa regola, chiamata dallo stesso posto
  // dell'accettazione di un invito, non per rifiutare la primissima org di un utente.
  try {
    await assertFreeOrgLimit(db, { userId: input.userId, joiningOrgId: org.id });
  } catch (limitError) {
    await db.from('orgs').delete().eq('id', org.id);
    throw limitError;
  }

  const { error: memberError } = await db
    .from('orgs_members')
    .insert({ org_id: org.id, user_id: input.userId, role: 'owner' })
    .select('id')
    .single();

  if (memberError) {
    await db.from('orgs').delete().eq('id', org.id);
    throw memberError;
  }

  await grantSignupCredits(db, { orgId: org.id, userId: input.userId }).catch((e) => console.error('[bootstrap] signup credits not granted', e));
  orgIdentify(org.id, { plan: FREE_PLAN, member_count: 1, created_at: new Date().toISOString() });
  return { orgId: org.id, slug: org.slug, role: 'owner' };
}

export const SIGNUP_GRANT_NOTE = 'signup_grant';
const UNIQUE_VIOLATION = '23505';

async function grantSignupCredits(db: Db, input: { orgId: string; userId: string }): Promise<void> {
  const { data: granted, error: readError } = await db.from('credit_ledger').select('id').eq('created_by', input.userId).eq('note', SIGNUP_GRANT_NOTE).limit(1);
  if (readError) {
    throw readError;
  }
  if (granted?.length) {
    return;
  }

  const { error } = await db.from('credit_ledger').insert({ org_id: input.orgId, kind: 'grant', source: 'promo', amount: CREDITS_PER_USD_GRANT, created_by: input.userId, note: SIGNUP_GRANT_NOTE });
  if (error && error.code !== UNIQUE_VIOLATION) {
    throw error;
  }
}

export function createFirstOrg(input: { userId: string; name: string }): Promise<FirstOrg> {
  return createFirstOrgWith(createServiceRoleDb(use('src/lib/server/tenancy/bootstrap.ts — createFirstOrg')), input);
}

export type AcceptOutcome =
  | { outcome: 'accepted'; orgId: string; role: OrgRole; already: boolean }
  | { outcome: 'invalid' }
  | { outcome: 'expired' }
  | { outcome: 'used' }
  | { outcome: 'wrong_email' };

export async function acceptInviteWith(
  db: Db,
  input: { token: string; userId: string; email: string; now?: Date }
): Promise<AcceptOutcome> {
  const now = input.now ?? new Date();

  const { data: invite, error } = await db
    .from('orgs_invites')
    .select('id, org_id, email, role, expires_at, accepted_at')
    .eq('token', hashInviteToken(input.token))
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!invite) {
    return { outcome: 'invalid' };
  }

  const status = inviteStatus(invite, now);
  const isLink = invite.email === LINK_INVITE_EMAIL;
  if (!isLink && invite.email.toLowerCase() !== input.email.toLowerCase()) {
    return { outcome: 'wrong_email' };
  }

  const { data: existing, error: memberError } = await db
    .from('orgs_members')
    .select('role')
    .eq('org_id', invite.org_id)
    .eq('user_id', input.userId)
    .maybeSingle();

  if (memberError) {
    throw memberError;
  }
  if (existing) {
    return { outcome: 'accepted', orgId: invite.org_id, role: existing.role as OrgRole, already: true };
  }
  if (status === 'expired') {
    return { outcome: 'expired' };
  }

  // Speso da un altro account: il link ha già fatto il suo lavoro e non ne fa un secondo.
  if (status === 'accepted') {
    return { outcome: 'used' };
  }

  // Stessa regola di createFirstOrgWith, stessa funzione: un'org gratuita in più oltre il limite
  // si rifiuta anche entrando da un invito, non solo creandone una. Un'org che ha già pagato non
  // è mai bloccata da questo controllo (assertFreeOrgLimit lo verifica per prima cosa).
  await assertFreeOrgLimit(db, { userId: input.userId, joiningOrgId: invite.org_id });

  const role = await seatedRole(db, invite.org_id, invite.role);
  const { error: insertError } = await db
    .from('orgs_members')
    .insert({ org_id: invite.org_id, user_id: input.userId, role })
    .select('id')
    .single();

  if (insertError) {
    throw insertError;
  }

  if (needsSeat(role) && (await syncedOrLogged(db, invite.org_id)) === SeatSync.Charged) {
    await tellOwnerOfSeat(db, { orgId: invite.org_id, editorEmail: input.email });
  }

  if (isLink) {
    return { outcome: 'accepted', orgId: invite.org_id, role: role as OrgRole, already: false };
  }

  const { error: markError } = await db
    .from('orgs_invites')
    .update({ accepted_at: now.toISOString() })
    .eq('id', invite.id)
    .eq('org_id', invite.org_id);

  if (markError) {
    throw markError;
  }

  await markAccepted(db, { inviteId: invite.id, userId: input.userId, now });

  return { outcome: 'accepted', orgId: invite.org_id, role: role as OrgRole, already: false };
}

const SEATED: ReadonlySet<SeatGate> = new Set([SeatGate.Charged, SeatGate.Included]);

async function seatedRole(db: Db, orgId: string, role: string): Promise<string> {
  if (!needsSeat(role) || isBypassOrg(orgId)) {
    return role;
  }
  const gate = await editorSeatGate(db, orgId).catch((e) => {
    console.error('[seats] seat state unreadable, the editor joins as a viewer', orgId, e);
    return null;
  });
  return gate && SEATED.has(gate) ? role : OrgRoleName.Viewer;
}

export function acceptInvite(input: { token: string; userId: string; email: string }): Promise<AcceptOutcome> {
  return acceptInviteWith(
    createServiceRoleDb(use('src/lib/server/tenancy/bootstrap.ts — acceptInvite')),
    input
  );
}
