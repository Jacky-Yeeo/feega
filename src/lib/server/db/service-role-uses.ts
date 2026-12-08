/**
 * IL REGISTRO DI CHI SCAVALCA LA RLS.
 *
 * `service_role` ha `bypassrls`: un client costruito con quella chiave legge e scrive ogni org di
 * ogni cliente. La RLS è la difesa, e questo file elenca i punti in cui è spenta — uno per riga,
 * con il motivo accanto, perché un'eccezione dichiarata in cinque posti diversi diverge alla prima
 * modifica e diverge in silenzio.
 *
 * Una voce nuova è una riga qui. Un percorso che non è qui non ottiene il client: `createServiceRoleDb`
 * esige la voce, quindi il default è la chiave anon e la RLS accesa.
 *
 * ⚠️ Nessuna voce vale per una richiesta che porta un `org_id` scelto da chi chiama. Il criterio
 * è uno: la service role serve quando NON c'è un utente a cui chiedere i permessi — un cron, un
 * webhook, la ricerca di una chiave API prima di sapere chi è. Se un utente c'è, il suo JWT basta.
 */
export type ServiceRoleUse = {
  /** Dove vive il codice che lo usa. */
  path: string;
  /** Perché non può esistere un JWT utente su quel percorso. */
  why: string;
  /** Le tabelle che tocca: il perimetro da riguardare quando il registro cresce. */
  tables: readonly string[];
};

export const SERVICE_ROLE_USES: readonly ServiceRoleUse[] = [
  {
    path: 'src/lib/server/cloud/visitor-db.ts — visitorDb (page /s/[id], its verdict action, /s/[id]/snapshot/[...path], the links list of the /app dashboard and the session comments API)',
    why: "A share link is opened by a signed-in visitor who is usually outside the host's org, so RLS (auth_org_ids) hides the session row from them and every visit would be a 404. The routes require a signed-in user, then read the one share_sessions row of the id in the URL, resolve the visitor's role (a removed member gets none and is refused), and, when the host chose collaborators-only, check the visitor belongs to the host org (orgs_members) and turn anyone else away; it writes only that user's share_members row and verdict for that session. The /app dashboard lists links with the same client because the sessions a user opened belong to other orgs: it reads only share_sessions rows the user hosts or has a share_members row for, orgs_members rows of that user, and host names, and writes nothing. org_id is copied from the session row, never from the request. The comments API lists and adds comments of the one session in the URL for a signed-in caller whose role in it resolves (host or non-removed visitor, any org); only the host may name another author, who must hold a role in that session.",
    tables: ['share_sessions', 'share_members', 'orgs_members', 'share_revisions', 'share_verdicts', 'share_comments', 'profiles', 'storage.objects']
  },
  {
    path: 'src/lib/server/cloud-vm/preview-bucket.ts — previewBucket (routes /api/cloud/previews and /p/[id])',
    why: "Feega Cloud client previews live in the private bucket `cloud-previews`, which grants nothing to anon/authenticated. Writes and deletes run only after the route checked the caller is signed in and has GitHub read access to the repo; reads serve a client who has no account, only a signed preview token checked before any call. Paths are <random id>/meta.json and <random id>/site/<normalized path>, never outside the id folder. It touches no table.",
    tables: ['storage.objects']
  },
  {
    path: 'src/lib/server/cloud-vm/room-gate.ts — roomGate (route /api/cloud/room)',
    why: "A Feega Cloud room is a private Realtime channel whose RLS admits only rows of cloud_room_members, and that table grants no write to anon/authenticated: a user must never seat themselves. The route upserts one (room, user_id, expires_at) row only after it checked the caller is signed in and has GitHub read access to the repo, or a connect code signed by the server; room is the server-derived channel name, user_id the session user or a fresh seat id, never a request value. It reads nothing.",
    tables: ['cloud_room_members']
  },
  {
    path: 'src/lib/server/updates/subscribers-db.ts — dbSubscribe (rotta POST /api/v1/updates/subscribe)',
    why: "The editor asks for an email after the first edit with no sign-in, so there is no user and no JWT, and update_subscribers grants nothing to anon/authenticated. It upserts one zod-validated, lowercased email and reads nothing.",
    tables: ['update_subscribers']
  },
  {
    path: 'src/lib/server/cli-device-db.ts — dbDeviceStore (routes /api/v1/cli/device, /api/v1/cli/device/token and page /cli/device)',
    why: "A terminal that cannot open a browser asks for a device code before any sign-in, and later polls for the session with only that code: no user and no JWT exist on those calls, and cli_device_codes grants nothing to anon/authenticated. The approval page runs after the user signed in, but the row it updates is found by the user code alone. Rows hold a hash of the device code, the user code, an expiry and the session sealed with the server secret; they are deleted when claimed.",
    tables: ['cli_device_codes']
  },
  {
    path: 'src/lib/server/telemetry/usage-db.ts — dbSink (rotta POST /api/v1/telemetry e initialize di /mcp)',
    why: "L'estensione e `npx feega` mandano l'uso prima e senza alcun login: non esiste un utente né un JWT, e la tabella non concede nulla ad anon/authenticated. Solo insert di righe validate da zod (evento, id anonimi dell'installazione e della sessione, versione, editor, OS, dispositivo, contatori, paese/regione/città dagli header Vercel, metadati del progetto come framework, gestore pacchetti, fasce di dimensione, host e visibilità del repo, hash salato dell'URL di un repo privato, id dispositivo hashato, browser e form factor ricavati dallo user agent senza salvarlo), mai IP, utente, percorsi, nomi di file o contenuto; l'initialize di /mcp, dopo il token, inserisce una sola riga mcp_session con il nome normalizzato del client, id casuali e nessun dato dell'utente; non legge nulla.",
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/admin/stats-db.ts — statsDb (page /app/admin/stats)',
    why: "usage_events grants nothing to anon/authenticated, and the rows are anonymous installs, not the viewer's org. The page load checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: SQL functions that return aggregate counts, plus the admin_active_now, admin_countries, admin_countries_v2, admin_retention, admin_retention_v2, admin_retention_v3 functions, which return counts per country, minute, day, week and week; admin_retention_v2 and v3 take fixed-whitelist filter arguments (unit, population, cohort entry, return event, CI, internal devices, day or week) and return the same counts; the v3 and countries_v2 functions leave out the installs seen on a device of the admin_internal_devices list. Until those functions exist it falls back to selecting install_id, created_at and country from usage_events (anonymous install ids, no emails) and aggregating in memory; the page never sends ids or rows to the browser.",
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/admin/internal-devices-db.ts — internalDevicesDb (page /app/admin/stats/devices)',
    why: "admin_internal_devices keeps the hashed ids of the team's own machines so the admin numbers leave them out; it grants nothing to anon/authenticated and its rows are not the viewer's org. The page load and both form actions check the signed-in email against the ADMIN_EMAILS allowlist before any call. It lists the rows with their event counts through admin_internal_devices_overview, upserts one row (a 32 hex device id and a label of at most 60 characters, both validated before the call) and deletes one row by id. It never returns events, install ids or any other user's data.",
    tables: ['admin_internal_devices', 'usage_events']
  },
  {
    path: 'src/lib/server/admin/projects-db.ts — projectsDb (page /app/admin/stats/projects)',
    why: "Project and device stats cover every anonymous install, so no org-scoped JWT can read them, and usage_events grants nothing to anon/authenticated. The page layout checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: the admin_projects_summary function returns counts per stack and device bucket plus public repo names; until it exists it falls back to selecting project_detected and opened rows (stack, buckets, hashed device id, public repo names) from usage_events and aggregating them in memory; the page only receives counts and the names of public repos, never install ids, hashes or private repo names.",
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/admin/growth-db.ts — growthDb (pages /app/admin/stats/growth and /adoption)',
    why: 'Growth counts cover every org and every install, so no org-scoped JWT can read them, and usage_events grants nothing to anon/authenticated. The page layout checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: the admin_growth_first_days and admin_growth_first_days_v2 functions return first-day counts per metric (v2 leaves out the installs seen on an internal device) over usage_events, profiles, orgs, share_sessions, share_members, cloud_projects and github_connections; until it exists it falls back to selecting one id and one timestamp per row from the same tables. The page only receives per-day counts, never ids, emails or names.',
    tables: ['usage_events', 'profiles', 'orgs', 'share_sessions', 'share_members', 'cloud_projects', 'github_connections']
  },
  {
    path: 'src/lib/server/admin/usage-rows-db.ts — usageRowsDb (pages /app/admin/stats/funnel, /errors and /sources)',
    why: 'The funnel and the error log read the events of every anonymous install, so no org-scoped JWT can read them, and usage_events grants nothing to anon/authenticated. The page layout and the timeline route check the signed-in email against ADMIN_EMAILS before any call. Read-only: it selects a fixed list of non-identifying columns (event, error class, install and session ids, editor, os, framework, country, version, timestamps) with a date lower bound, an optional error-event filter and a lookup of one row by id with its neighbours on the same install. The page only receives counts, a short install prefix and event names, never a full install id.',
    tables: ['usage_events']
  },
  {
    path: 'src/lib/server/cloud-emails/send-once.ts — dbStore (sendOnce)',
    why: "An email goes out from a webhook, a cron or another user's action (an invite, a share, a failed payment), so the recipient has no session, and user_emails grants nothing to anon/authenticated: only the server writes it. user_id is the recipient the caller resolved, never a value chosen by a request. It inserts one (user_id, kind, ref_id) row to claim the send, deletes that same row if the send fails, and reads nothing.",
    tables: ['user_emails']
  },
  {
    path: 'src/lib/server/product-events/track.ts — track',
    why: "Il funnel nasce prima del login (un visitatore anonimo che arriva dalla landing) e la tabella non concede nulla ad anon/authenticated: solo il server scrive. Inserisce una riga con evento, id e props senza testo dei prompt; non legge nulla.",
    tables: ['product_events']
  },
  {
    path: 'src/lib/server/core-usage.ts — profileIsInternal',
    why: "Un evento di prodotto nasce anche fuori da una richiesta con sessione (un render che finisce, una chiave API): per escludere il team come fa il browser serve l'email dell'utente che ha agito. Legge solo profiles.email per quell'id, e fuori esce solo il booleano interno/no, mai l'email.",
    tables: ['profiles']
  },
  {
    path: 'src/lib/server/library/storage-store.ts — storageStore (routes /api/v1/library/pro/[id] and /api/v1/library/pro/[id]/preview)',
    why: "The Pro template source lives in the private bucket `library-pro`, which grants nothing to anon/authenticated: only the server reads it, and only after the route resolved the caller's org and the org's Cloud subscription was confirmed. The path read is <id>/latest.json or <id>/<version>/<framework>/<file>, where id is validated against a slug pattern and framework against a fixed list, never a free path from the caller. The preview route reads, for anyone, only the html variant (index.html and style.css) of an id listed in the public pro manifests: the rendered item that the live preview shows, never a framework source. Read-only; it writes nothing and touches no table.",
    tables: ['storage.objects']
  },
  {
    path: 'src/lib/server/cli-auth.ts — authenticateApiKey',
    why: "La chiave API va risolta in un utente PRIMA di sapere chi è: non esiste ancora un JWT su cui far girare la RLS. La lettura è su key_hash e non accetta nulla da chi chiama oltre la chiave stessa; dopo la risoluzione il lavoro continua con il client dell'utente.",
    tables: ['api_keys']
  },
  {
    path: 'src/lib/server/tenancy/bootstrap.ts — createFirstOrg (also every org made with "New organisation", team/orgs.ts createOrg)',
    why: "Alla creazione non esiste ancora una riga in orgs_members, quindi auth_org_ids() è vuoto e la policy rifiuterebbe l'insert della org e del suo primo membro. È l'unico punto in cui la RLS non può funzionare per costruzione: l'appartenenza sta nascendo. Non accetta un org_id da chi chiama — lo crea, e il membro è sempre l'utente della sessione. Legge/scrive anche credit_ledger (assertFreeOrgLimit): il limite di org gratuite è deciso qui, non altrove.",
    tables: ['orgs', 'orgs_members', 'credit_ledger']
  },
  {
    path: 'src/lib/server/tenancy/rename-org.ts — renameOrg',
    why: "The database refuses UPDATE on orgs to authenticated (20261114_orgs_read_only.sql), so a session cannot rename its own org. The onboarding action calls it only after listMemberships, with the user's own client (RLS), confirmed the caller is an owner of that org and its name is still the auto-created one; the org_id comes from that membership, never from the form. Writes only orgs.name and updated_at.",
    tables: ['orgs']
  },
  {
    path: 'src/lib/server/referrals/referrals.ts — referralsDb (qualifyOnOpen, called by the editor projects/seen route)',
    why: "A referral row belongs to the inviter's org and names the invitee, who has no right to write it: the database refuses writes on referrals to authenticated. When the invitee opens the editor the route has a signed-in user, but the row to qualify was created by someone else. The update is keyed by invitee_id = the session user, only touches rows already accepted and not yet qualified, and sets qualified_at once; it never takes an id from the request.",
    tables: ['referrals']
  },
  {
    path: 'src/lib/server/team/writer.ts — TeamCtx.writer (setRole, invite, resend, invite link, rename)',
    why: "A role change or an editor invite can add a paid seat, so no session may write orgs_members.role or orgs_invites: the database refuses both to authenticated (20261114_tenancy_writes_server_only.sql). The org_id comes from the URL or the caller's chosen membership, but runTeamOp reaches a write only after memberRole read the caller's role in that org with the caller's own client (RLS) and can() allowed the op, and after the seat check: the service role writes the one row that check approved, never a row chosen without it. Renaming writes only orgs.name and updated_at, after can() allowed Rename to an owner of that org (the database refuses UPDATE on orgs to authenticated). Removing a member, leaving and revoking an invite stay on the caller's session.",
    tables: ['orgs_members', 'orgs_invites', 'orgs', 'referrals']
  },
  {
    path: 'src/lib/server/tenancy/bootstrap.ts — acceptInvite',
    why: "Chi accetta non è ancora membro di quell'org: auth_org_ids() non la contiene, e la policy org_isolation su orgs_invites nasconderebbe l'invito proprio a chi lo sta usando. L'org_id non arriva da fuori, si LEGGE dalla riga trovata per impronta del token; il token in chiaro non è mai salvato e scaduto, inesistente o già speso rispondono tutti allo stesso modo. Legge anche credit_ledger (assertFreeOrgLimit): lo stesso limite di org gratuite di createFirstOrg si applica anche a un invito accettato. Accepting an editor reads orgs (the seat state) and, when a seat is charged, the owner's email in profiles to tell them.",
    tables: ['orgs_invites', 'orgs_members', 'credit_ledger', 'orgs', 'profiles', 'referrals']
  },
  {
    path: 'src/routes/api/v1/billing/seats/reconcile — the hourly seat reconcile cron',
    why: "A cron has no user. It lists the orgs that have a subscription, oldest checked first, and sets each Stripe item quantity to that org's count of editors. It reads orgs.stripe_subscription_id and orgs_members.role, writes orgs.seats_checked_at (its cursor) and, through recordPaidSeats, orgs.seats_paid/seats_paid_until.",
    tables: ['orgs', 'orgs_members']
  },
  {
    path: 'src/lib/server/team/seat-billing.ts — recordPaidSeats',
    why: "orgs.seats_paid decides whether re-adding an editor this period is free, and orgs.seats_sync_until serialises seat changes per team, so no session may write either: a member who could set them would get free seats or block billing. syncSeats calls only the service-role RPCs claim_seat_sync, record_paid_seats (raises seats_paid within a period, in SQL) and release_seat_sync.",
    tables: ['orgs']
  },
  {
    path: 'src/lib/server/account/account-server.ts — deleteAccount',
    why: "Cancellare il proprio account (GDPR art. 17) tocca righe che la RLS non lascia toccare a nessun JWT: auth.users, i riferimenti actor_id in org condivise, lo storage `${userId}/` e quello delle org di cui l'utente era l'unico membro. Lo user_id è sempre quello della sessione, verificata di recente e confermata a mano; nessun org_id arriva da chi chiama. La funzione SQL delete_account rifiuta se un'org resterebbe senza proprietario, cancella solo le org senza altri membri, e scrive in account_deletions un conteggio senza dati personali.",
    tables: ['orgs_members', 'orgs', 'account_deletions', 'profiles', 'chat_threads', 'nodes', 'chat_messages']
  },
  {
    path: 'src/lib/server/cloud/notify-db.ts — dbNotifyStore (session-shared push, the 15-minute comments digest cron)',
    why: "A push or a digest goes to other people: members who have no request in flight, and the digest runs from a cron with no user. RLS lets a user read only their own push_subscriptions, so reaching a teammate's device needs the service role. org_id and the recipient are read from the session row or the org being notified, never from a request body. Reads orgs_members (user ids of one org), push_subscriptions (endpoint and keys of those users), unresolved share_comments of one 15-minute window with their session, and profiles.email of the host; deletes only push_subscriptions rows the push service reported gone.",
    tables: ['orgs_members', 'push_subscriptions', 'share_comments', 'share_sessions', 'profiles']
  },
  {
    path: 'src/lib/server/mcp/oauth-db.ts — dbOAuthStore (routes /oauth/register, /oauth/authorize, /oauth/token, /oauth/revoke and /mcp)',
    why: "The remote MCP is called by Claude with an opaque Feega token, not a Supabase JWT, so no user JWT exists on these paths and mcp_oauth_* grant nothing to anon/authenticated. A grant row is created only after /oauth/authorize saw the signed-in user and the user pressed allow; its user_id is that session user, never a request value. Tokens and codes are stored as SHA-256 hashes. The profile settings page lists and revokes the grants of the signed-in user only: both queries filter on user_id from the session, and a revoke deletes the rows of that user and the client id in the form. Reads and writes touch only rows of the client, code or token hash presented.",
    tables: ['mcp_oauth_clients', 'mcp_oauth_codes', 'mcp_oauth_grants']
  },
  {
    path: 'src/lib/server/mcp/audit-db.ts — dbAudit (route /mcp)',
    why: "A /mcp tool call carries an MCP token that maps to a user_id, not a Supabase session, so there is no user JWT to insert with, and agent_actions grants insert to nobody but the server. A row is written only after the tool resolved the project from the caller's own teams and checked the edit role; org_id and project_id are copied from that resolved project and user_id from the verified token, never from the request. Arguments are redacted before they get here: file contents and snippets are stored as their length. The same writer deletes rows older than 30 days, at most once an hour. It reads nothing.",
    tables: ['agent_actions']
  },
  {
    path: 'src/lib/server/mcp/ports-db.ts — dbOrgIds, dbProjects, dbLive, dbCloudFacts, dbAccountOf, dbAllowanceOf, dbProjectName (route /mcp)',
    why: "A /mcp request carries an MCP token that maps to a user_id, not a Supabase session, so RLS has no JWT to evaluate. The org ids are read from orgs_members for that verified user_id only, and every project, presence and share_sessions query is filtered with .in('org_id', those ids): the tools never take an org_id from the request. open_project reads the caller's own orgs_members row for the project's org (role) and the plan of that org (orgs billing columns, editor count). Read-only.",
    tables: ['orgs_members', 'orgs', 'projects', 'project_presence', 'profiles', 'cloud_projects', 'share_sessions', 'team_projects', 'auth.users']
  },
  {
    path: 'src/lib/server/repos/github-connections.ts — githubVault (routes /api/cloud/*, /api/v1/me/settings/github and /mcp)',
    why: "The user-to-server GitHub token is sealed with the server secret and github_connections grants the authenticated role only the non-secret columns, so the sealed grant and the installation ids that authorise edits are readable and writable by the server alone. The remote MCP carries an MCP token that maps to a user_id, not a Supabase session, so it has no JWT either. Every call takes the user_id of the verified session or MCP token, never a request value, and touches only that user's row. The status shown to the user is read with the user's own JWT (RLS own row).",
    tables: ['github_connections']
  },
  {
    path: 'src/lib/server/repos/github-connections.ts — orgGithubVault (routes /api/cloud/github, /api/v1/site-edit/*)',
    why: "The team's GitHub grant is sealed with the server secret and org_github_connections grants the authenticated role only the non-secret columns, so the sealed grant is readable and writable by the server alone. Every call takes the org id of a verified membership: connecting needs owner or admin (ManageSites), and the Studio and extension routes use the grant only after the caller is a member allowed to use Studio and the site belongs to that org. The sealed grant never reaches the browser.",
    tables: ['org_github_connections']
  },
  {
    path: 'src/lib/server/github-account/team-live.ts — membersOf (routes /api/cloud/*, /api/v1/site-edit/*, /api/v1/sessions and /mcp)',
    why: "The team's GitHub grant lives on the org, and a legacy grant sealed to one member is re-sealed to the org the first time the org is read. Finding the members who hold a legacy grant needs the whole member list, which a content editor's JWT cannot read (RLS hides it) and a /mcp token has no JWT for. The org id is that of a verified membership or of a project the caller was already allowed to open, never a request value, and only user_id and role are selected: only the grants of roles allowed ManageGithub are adopted.",
    tables: ['orgs_members']
  },
  {
    path: 'src/lib/server/cloud-env/service-db.ts — envDb (routes /api/v1/projects/[id]/env and /api/v1/site-edit/keys, /invite-keys and /views)',
    why: "cloud_project_env lists names to org members through RLS and holds no value: each value is a Supabase Vault secret, written and read only by the SECURITY DEFINER functions cloud_env_set, cloud_env_delete and cloud_env_values, whose EXECUTE is granted to service_role alone. The route authenticates a signed-in user (never an API key), reads the project's org from the team_projects row under that user's own RLS, resolves the user's role in that org, and only then takes this client: names are listed for owner, admin and member, and writes and deletes need owner or admin (ManageSecrets). The functions take the org from the project row, never from the request, and updated_by is the signed-in user. Values are never read back to the caller. The site-edit routes use the same client for the project of a registered site (team_projects row of the site's org and repo): keys lists names to owner, admin and developer (UploadViewKeys), keys PUT stores only names that a view of the repo uses, invite-keys PUT stores environment variable names the editor read from the developer's own .env for a registered site (owner, admin and developer only, never read back), and views resolves the team_projects row of the site's org and repo through this client, since RLS hides it from content editors, then reads the values into server memory to run one view and returns rows only, never a name or a value.",
    tables: ['cloud_project_env']
  },
  {
    path: 'src/lib/server/cloud-sandbox/service-db.ts — sandboxDb (routes /api/cloud/sandbox/open, status, activity, stay and stop, the crons /api/v1/cloud/sandbox/reap and stop-all, and the cost line of the admin Billing page)',
    why: "The admin Billing page reads the sandbox sessions of every org, after the layout checked the signed-in email against ADMIN_EMAILS; it shows sums, never a row. cloud_sandboxes and cloud_sandbox_sessions grant the authenticated role select only: a sandbox row is written by the server after the route checked the user is signed in, belongs to the project's org and may edit, and the org is read from the team_projects row, never from the request. The reaper and stop-all are crons with no user. It also writes share_sessions.last_seen_at for the session of a sandbox the server runs, since nothing in the sandbox has a JWT to heartbeat with, and inserts the share_sessions row (and its cloud_projects row) for the member who opened the sandbox, host and org taken from that user and the project row. The abuse rules live here too: before an open the server reads the live sandboxes and the last day's sessions of the signed-in user and whether a pause flag covers that user or org; the reap cron writes a cloud_sandbox_flags row for a user or org past the daily thresholds, and one cloud_sandbox_reconciles row for every sandbox it closes, stops or removes, which the admin Sandboxes page lists with the hours and cost of the week; the admin Sandboxes page, after the layout checked ADMIN_EMAILS, lists the flags and the last 50 sandboxes with shortened ids, resolves one flag per Unpause click, and reads one profile email only when the admin opens that row. When the server boots or wakes a sandbox it reads the cloud_project_env rows of that one project, taken from the team_projects row the route already checked the user may edit, and reads their values through cloud_env_values into the host process environment only; the status poll reads them again, for the same project, only to hide their values inside a failure or app reason before it reaches the page. It never writes the table.",
    tables: ['cloud_sandboxes', 'cloud_sandbox_sessions', 'cloud_sandbox_flags', 'cloud_sandbox_reconciles', 'share_sessions', 'cloud_projects', 'profiles', 'cloud_project_env']
  },
  {
    path: 'src/lib/server/admin/collab-db.ts — collabDb (page /app/admin/stats/collaboration)',
    why: "Collaboration counts cover every org, so no org-scoped JWT can read them. The page layout checks the signed-in email against the ADMIN_EMAILS allowlist before any call. Read-only: it selects share_sessions, share_members, share_comments, orgs_invites, orgs_members and profiles columns (ids, roles, timestamps, and the profile email used only to match an accepted invite and to drop our own test account) and aggregates them in memory; the page only receives per-day counts and averages, never ids, emails or comment bodies.",
    tables: ['share_sessions', 'share_members', 'share_comments', 'orgs_invites', 'orgs_members', 'profiles']
  },
  {
    path: 'src/lib/server/site-edit/service-db.ts — scheduleDb (cron /api/v1/site-edit/schedules/run)',
    why: "A scheduled publish runs from a cron with no user and no JWT. The cron route checks the CRON_SECRET bearer, then claims the rows of site_schedules that are due with one UPDATE ... WHERE status = 'scheduled' (a second run finds none), and publishes each snapshot with the org's own GitHub connection after re-reading the org_sites row of that schedule's org and origin. It clears only the site_drafts rows that still equal the snapshot and records the outcome on the schedule row. org_id and origin come from the schedule row written by a signed-in member, never from a request.",
    tables: ['site_schedules', 'site_drafts', 'org_sites']
  }
] as const;
