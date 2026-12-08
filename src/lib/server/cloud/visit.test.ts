import { describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({} as Record<string, string | undefined>));
vi.mock('$env/dynamic/private', () => ({ env }));

const plan = vi.hoisted(() => ({ planOf: vi.fn(async () => { throw new Error('a visit must not read the plan'); }) }));
vi.mock('./plan', () => plan);

import { fakeDb } from './testing/fake-db';
import { TokenCheck, verifyToken } from './token';
import { GUEST_PREFIX } from './guest';
import { safeVisitorPath, visit, visitAsGuest, VisitKind } from './visit';

const SECRET = 'relay-secret';
const NOW = new Date('2026-11-21T10:00:00Z');
const SID = 'abcdefghij';

function session(over: Record<string, unknown> = {}) {
  return {
    id: SID,
    org_id: 'org-1',
    project_id: 'p1',
    host_user_id: 'host-1',
    project_name: 'Landing',
    visitor_role: 'viewer',
    status: 'live',
    started_at: '2026-11-21T09:00:00Z',
    closed_at: null,
    expires_at: '2026-11-21T21:00:00Z',
    snapshot_path: null,
    ...over
  };
}

const run = (db: ReturnType<typeof fakeDb>, userId: string, next: string | null = '/dashboard', hostOffline = false) => visit(db, { sid: SID, userId, next, secret: SECRET, now: NOW, hostOffline });

describe('visit of a collaborators-only session', () => {
  const orgSession = () => session({ visibility: 'org' });
  const members = [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }];

  it('lets a member of the host org in', async () => {
    const db = fakeDb({ share_sessions: [orgSession()], orgs_members: members });

    expect((await run(db, 'ada')).kind).toBe(VisitKind.Enter);
  });

  it('lets the host in', async () => {
    const db = fakeDb({ share_sessions: [orgSession()] });

    expect((await run(db, 'host-1')).kind).toBe(VisitKind.Enter);
  });

  it('turns a signed-in stranger away without recording them', async () => {
    const db = fakeDb({ share_sessions: [orgSession()], orgs_members: members });

    expect((await run(db, 'stranger')).kind).toBe(VisitKind.OrgOnly);
    expect(db.tables.share_members ?? []).toEqual([]);
  });

  it('still lets a stranger into a link session', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link' })], orgs_members: members });

    expect((await run(db, 'stranger')).kind).toBe(VisitKind.Enter);
  });

  it('keeps a removed org member out', async () => {
    const db = fakeDb({
      share_sessions: [orgSession()],
      orgs_members: members,
      share_members: [{ session_id: SID, org_id: 'org-1', user_id: 'ada', role: 'viewer', removed_at: '2026-11-21T09:30:00Z' }]
    });

    expect((await run(db, 'ada')).kind).toBe(VisitKind.Removed);
  });
});

describe('visit', () => {
  it('sends a member to the session origin with a signed visitor token and the path to open', async () => {
    const db = fakeDb({ share_sessions: [session()] });

    const result = await run(db, 'ada');

    expect(result.kind).toBe(VisitKind.Enter);
    const url = new URL((result as { url: string }).url);
    expect(url.origin).toBe(`http://${SID}.localhost:8787`);
    expect(url.pathname).toBe('/__feega/auth');
    expect(url.searchParams.get('next')).toBe('/dashboard');

    const verdict = await verifyToken(url.searchParams.get('token')!, SECRET, NOW.getTime());
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: SID, role: 'viewer', sub: 'ada', org: 'org-1' } });
  });

  it('builds the session origin from SESSION_ORIGIN_TEMPLATE', async () => {
    env.SESSION_ORIGIN_TEMPLATE = 'https://{sid}.sessions.test';
    const db = fakeDb({ share_sessions: [session()] });

    const result = await run(db, 'ada');

    expect(new URL((result as { url: string }).url).origin).toBe(`https://${SID}.sessions.test`);
    delete env.SESSION_ORIGIN_TEMPLATE;
  });

  it('puts the visitor name in the token so the host sees who is there', async () => {
    const db = fakeDb({ share_sessions: [session()], profiles: [{ id: 'ada', name: 'Ada Lovelace', email: 'ada@example.test' }] });

    const result = await run(db, 'ada');

    const verdict = await verifyToken(new URL((result as { url: string }).url).searchParams.get('token')!, SECRET, NOW.getTime());
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { name: 'Ada Lovelace' } });
  });

  const claimsOf = async (result: Awaited<ReturnType<typeof run>>) => {
    const verdict = await verifyToken(new URL((result as { url: string }).url).searchParams.get('token')!, SECRET, NOW.getTime());
    return (verdict as { claims: Record<string, unknown> }).claims;
  };

  it('puts the chosen name and picture of the visitor in the token', async () => {
    const profile = { id: 'ada', name: 'Provider Ada', first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', avatar_url: 'https://g.co/p.png', avatar_upload_url: 'https://s.co/up.webp' };
    const db = fakeDb({ share_sessions: [session()], profiles: [profile] });

    expect(await claimsOf(await run(db, 'ada'))).toMatchObject({ name: 'Ada Lovelace', avatar: 'https://s.co/up.webp' });
  });

  it('leaves the picture out when the visitor has none or an unsafe one', async () => {
    const db = fakeDb({ share_sessions: [session()], profiles: [{ id: 'ada', name: 'Ada', email: 'a@x.test', avatar_url: 'http://insecure.test/a.png' }] });

    expect(await claimsOf(await run(db, 'ada'))).not.toHaveProperty('avatar');
  });

  it('marks a visitor outside the host org as a guest', async () => {
    const db = fakeDb({ share_sessions: [session()], profiles: [{ id: 'ada', name: 'Ada', email: 'a@x.test' }], orgs_members: [{ org_id: 'org-1', user_id: 'bob', role: 'developer' }] });

    expect(await claimsOf(await run(db, 'ada'))).toMatchObject({ guest: true });
    expect(await claimsOf(await run(db, 'bob'))).not.toHaveProperty('guest');
  });

  it('records an org member as a member with the session role', async () => {
    const db = fakeDb({ share_sessions: [session({ visitor_role: 'editor' })], orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }] });

    await run(db, 'ada');

    expect(db.tables.share_members).toEqual([expect.objectContaining({ user_id: 'ada', role: 'editor', org_id: 'org-1' })]);
  });

  it('signs a viewer token for an org viewer, though the session default is editor', async () => {
    const db = fakeDb({ share_sessions: [session({ visitor_role: 'editor' })], orgs_members: [{ org_id: 'org-1', user_id: 'vera', role: 'viewer' }] });

    const token = new URL(((await run(db, 'vera')) as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { role: 'viewer' } });
    expect(db.tables.share_members).toEqual([expect.objectContaining({ user_id: 'vera', role: 'viewer' })]);
  });

  it('lets a signed-in stranger with the link view only, even when the session default is editor', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link', visitor_role: 'editor' })] });

    const token = new URL(((await run(db, 'stranger')) as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { role: 'viewer' } });
    expect(db.tables.share_members).toEqual([expect.objectContaining({ user_id: 'stranger', role: 'viewer' })]);
  });

  it('makes the stranger an editor once the host promotes them', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link', visitor_role: 'editor' })], share_members: [{ session_id: SID, org_id: 'org-1', user_id: 'stranger', role: 'editor', removed_at: null }] });

    const token = new URL(((await run(db, 'stranger')) as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { role: 'editor' } });
  });

  it('joins an org member of a link session as an editor', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link', visitor_role: 'editor' })], orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }] });

    const token = new URL(((await run(db, 'ada')) as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { role: 'editor' } });
  });

  it('gives the visitor the promoted role, not the session default', async () => {
    const db = fakeDb({ share_sessions: [session()], share_members: [{ session_id: SID, org_id: 'org-1', user_id: 'ada', role: 'editor', removed_at: null }] });

    const result = await run(db, 'ada');
    const token = new URL((result as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { role: 'editor' } });
  });

  it('lets the host in as an editor without adding a member row', async () => {
    const db = fakeDb({ share_sessions: [session()] });

    const result = await run(db, 'host-1');
    const token = new URL((result as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { role: 'editor' } });
    expect(db.tables.share_members ?? []).toHaveLength(0);
  });

  it('caps the token at the session expiry', async () => {
    const db = fakeDb({ share_sessions: [session({ expires_at: '2026-11-21T10:30:00Z' })] });

    const result = await run(db, 'ada');
    const token = new URL((result as { url: string }).url).searchParams.get('token')!;

    expect(await verifyToken(token, SECRET, NOW.getTime())).toMatchObject({ claims: { exp: Date.parse('2026-11-21T10:30:00Z') / 1000 } });
  });

  it('is not found for a session the user cannot see', async () => {
    expect(await run(fakeDb(), 'ada')).toEqual({ kind: VisitKind.NotFound });
  });

  it('refuses a member the host removed', async () => {
    const db = fakeDb({ share_sessions: [session()], share_members: [{ session_id: SID, org_id: 'org-1', user_id: 'ada', role: 'editor', removed_at: '2026-11-21T09:30:00Z' }] });

    expect(await run(db, 'ada')).toEqual({ kind: VisitKind.Removed });
  });

  it('shows a closed session read only, with its snapshot and every comment', async () => {
    const db = fakeDb({
      orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }],
      share_sessions: [session({ status: 'closed', closed_at: '2026-11-21T09:50:00Z', snapshot_path: 'org-1/abcdefghij.zip' })],
      share_comments: [{ id: 'c1', session_id: SID, author_id: 'ada', author_name: 'Ada', body: 'b', selector: 's', source_file: 'f', source_line: 1, source_col: 1, parent_id: null, created_at: '2026-11-21T09:10:00Z', resolved_at: '2026-11-21T09:20:00Z', resolved_by: 'host-1' }]
    });

    const result = await run(db, 'ada');

    expect(result).toMatchObject({ kind: VisitKind.Ended, ended: { projectName: 'Landing', endedAt: '2026-11-21T09:50:00Z', snapshot: true } });
    expect((result as { ended: { comments: unknown[] } }).ended.comments).toHaveLength(1);
    expect(db.tables.share_members ?? []).toHaveLength(0);
  });

  describe('the comments of a closed link session', () => {
    const comment = (id: string, authorId: string) => ({ id, session_id: SID, author_id: authorId, author_name: authorId, body: 'b', selector: 's', source_file: 'f', source_line: 1, source_col: 1, parent_id: null, created_at: '2026-11-21T09:10:00Z', resolved_at: null, resolved_by: null });
    const closed = () => session({ status: 'closed', closed_at: '2026-11-21T09:50:00Z', visibility: 'link' });
    const idsFor = async (db: ReturnType<typeof fakeDb>, userId: string) => ((await run(db, userId)) as { ended: { comments: { id: string }[] } }).ended.comments.map((c) => c.id);

    it('stay with the team: a stranger sees only their own', async () => {
      const db = fakeDb({ orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }], share_sessions: [closed()], share_comments: [comment('c1', 'ada'), comment('c2', 'stranger')] });

      expect(await idsFor(db, 'stranger')).toEqual(['c2']);
    });

    it('are all visible to a member of the org and to the host', async () => {
      const db = fakeDb({ orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }], share_sessions: [closed()], share_comments: [comment('c1', 'ada'), comment('c2', 'stranger')] });

      expect(await idsFor(db, 'ada')).toEqual(['c1', 'c2']);
      expect(await idsFor(db, 'host-1')).toEqual(['c1', 'c2']);
    });
  });

  it('shows a live session whose host is offline as read only, without joining it', async () => {
    const db = fakeDb({ share_sessions: [session({ snapshot_path: 'org-1/abcdefghij.zip' })] });

    const result = await run(db, 'ada', '/', true);

    expect(result).toMatchObject({ kind: VisitKind.Ended, ended: { projectName: 'Landing', hostOffline: true, snapshot: true, mayDecide: true } });
    expect(db.tables.share_members ?? []).toHaveLength(0);
  });

  it('still refuses a removed member when the host is offline', async () => {
    const db = fakeDb({ share_sessions: [session()], share_members: [{ session_id: SID, org_id: 'org-1', user_id: 'ada', role: 'editor', removed_at: '2026-11-21T09:30:00Z' }] });

    expect(await run(db, 'ada', '/', true)).toEqual({ kind: VisitKind.Removed });
  });

  it('marks an ended session as not offline', async () => {
    const db = fakeDb({ share_sessions: [session({ status: 'closed', closed_at: '2026-11-21T09:50:00Z' })] });

    expect(await run(db, 'ada')).toMatchObject({ ended: { hostOffline: false } });
  });

  it('treats an expired live session as ended', async () => {
    const db = fakeDb({ share_sessions: [session({ expires_at: '2026-11-21T09:59:00Z' })] });

    expect((await run(db, 'ada')).kind).toBe(VisitKind.Ended);
  });
});

describe('visiting a live link is free', () => {
  const live = () => session({ visibility: 'link', visitor_role: 'editor' });

  it('lets a guest into the live link of an unsubscribed host without reading the plan', async () => {
    const db = fakeDb({ share_sessions: [live()] });

    const result = await visitAsGuest(db, { sid: SID, next: '/', secret: SECRET, now: NOW });

    expect(result.kind).toBe(VisitKind.Enter);
    expect(plan.planOf).not.toHaveBeenCalled();
  });

  it('lets a signed-in visitor from another org in without reading the plan', async () => {
    const db = fakeDb({ share_sessions: [live()], orgs_members: [{ org_id: 'org-1', user_id: 'host-1', role: 'owner' }] });

    expect((await run(db, 'stranger')).kind).toBe(VisitKind.Enter);
    expect(plan.planOf).not.toHaveBeenCalled();
  });
});

describe('safeVisitorPath', () => {
  it('keeps same-origin paths and drops anything that could leave the session origin', () => {
    expect(safeVisitorPath('/a/b?c=1')).toBe('/a/b?c=1');
    expect(safeVisitorPath('//evil.test')).toBe('/');
    expect(safeVisitorPath('/\\evil.test')).toBe('/');
    expect(safeVisitorPath('https://evil.test')).toBe('/');
    expect(safeVisitorPath(null)).toBe('/');
  });
});

describe('the short ticket in the sign in link', () => {
  const ticketOf = async (result: Awaited<ReturnType<typeof visit>>) => {
    const token = new URL((result as { url: string }).url).searchParams.get('token')!;
    return ((await verifyToken(token, SECRET, NOW.getTime())) as { claims: Record<string, unknown> }).claims;
  };
  const withTickets = (db: ReturnType<typeof fakeDb>, userId: string) => visit(db, { sid: SID, userId, next: '/', secret: SECRET, now: NOW, tickets: true });

  it('lasts a minute, and names where the session ends and what it is for', async () => {
    const db = fakeDb({ share_sessions: [session()] });

    const claims = await ticketOf(await withTickets(db, 'ada'));

    expect(claims).toMatchObject({ aud: 'auth', exp: NOW.getTime() / 1000 + 60, sx: new Date('2026-11-21T21:00:00Z').getTime() / 1000 });
  });

  it('is the long token for an older relay, when tickets are not switched on', async () => {
    const db = fakeDb({ share_sessions: [session()] });

    const claims = await ticketOf(await run(db, 'ada'));

    expect(claims).toMatchObject({ exp: new Date('2026-11-21T21:00:00Z').getTime() / 1000 });
    expect(claims).not.toHaveProperty('sx');
  });

  it('is the same for a guest', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link' })] });

    const out = await visitAsGuest(db, { sid: SID, next: '/', secret: SECRET, now: NOW, tickets: true });

    expect(await ticketOf(out as never)).toMatchObject({ aud: 'auth', exp: NOW.getTime() / 1000 + 60, guest: true });
  });
});

describe('visit as a guest', () => {
  const guest = (db: ReturnType<typeof fakeDb>) => visitAsGuest(db, { sid: SID, next: '/', secret: SECRET, now: NOW });

  it('lets a guest into a link session as a viewer named Guest, even when signed-in visitors edit', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link', visitor_role: 'editor' })] });

    const out = await guest(db);

    expect(out.kind).toBe(VisitKind.Enter);
    const token = new URL((out as { url: string }).url).searchParams.get('token')!;
    const checked = await verifyToken(token, SECRET, NOW.getTime());
    expect(checked).toMatchObject({ check: TokenCheck.Valid, claims: { sid: SID, role: 'viewer', name: 'Guest' } });
    expect((checked as { claims: { sub: string } }).claims.sub.startsWith(GUEST_PREFIX)).toBe(true);
  });

  it('gives every guest an identity of their own', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link' })] });
    const sub = async () => {
      const token = new URL(((await guest(db)) as { url: string }).url).searchParams.get('token')!;
      return ((await verifyToken(token, SECRET, NOW.getTime())) as { claims: { sub: string } }).claims.sub;
    };

    expect(await sub()).not.toBe(await sub());
  });

  it('never records a guest as a member', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'link' })] });

    await guest(db);

    expect(db.tables.share_members ?? []).toEqual([]);
  });

  it('refuses a guest on a collaborators-only session', async () => {
    const db = fakeDb({ share_sessions: [session({ visibility: 'org' })] });

    expect((await guest(db)).kind).toBe(VisitKind.SignInRequired);
  });

  const ended = (over: Record<string, unknown> = {}) => session({ visibility: 'link', closed_at: '2026-11-21T09:30:00Z', status: 'closed', snapshot_path: 'org-1/abcdefghij.zip', ...over });
  const comment = { id: 'c1', session_id: SID, author_id: 'ada', author_name: 'Ada', body: 'b', selector: 's', source_file: 'f', source_line: 1, source_col: 1, parent_id: null, created_at: '2026-11-21T09:10:00Z', resolved_at: null, resolved_by: null };

  it('shows a guest the ended link session read only, with its snapshot and without the team comments', async () => {
    const db = fakeDb({ share_sessions: [ended()], share_comments: [comment] });

    const out = await guest(db);

    expect(out).toMatchObject({ kind: VisitKind.Ended, ended: { projectName: 'Landing', snapshot: true, comments: [], mayDecide: false, hostOffline: false } });
    expect(db.tables.share_members ?? []).toEqual([]);
  });

  it('shows a guest an expired link session as ended', async () => {
    const out = await guest(fakeDb({ share_sessions: [session({ visibility: 'link', expires_at: '2026-11-21T09:59:00Z' })] }));

    expect(out.kind).toBe(VisitKind.Ended);
  });

  it('still refuses a guest on an ended collaborators-only session', async () => {
    expect((await guest(fakeDb({ share_sessions: [ended({ visibility: 'org' })] }))).kind).toBe(VisitKind.SignInRequired);
  });

  it('says not found to a guest on an unknown session', async () => {
    expect((await guest(fakeDb({ share_sessions: [] }))).kind).toBe(VisitKind.NotFound);
  });
});
