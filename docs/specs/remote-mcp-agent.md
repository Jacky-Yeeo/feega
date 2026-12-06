# Feega remote MCP: an AI agent drives a Cloud sandbox

Status: draft for approval, 2026-12-06. Spec only, no code. Companion to `docs/specs/cloud-remote-sandbox.md`.

## 1. Goal

The AI in Feega Cloud is the remote MCP and nothing else: an agent the user already has (Claude.ai on phone, web or desktop, or a local agent on desktop through MCP) edits a Cloud project end to end: files, commands, dev server, env vars, sandbox lifecycle, editor, git. The conversation lives in the agent's own app. The Cloud chat panel is the window onto what the agent does: live steps, undo, status. No agent CLI runs in the sandbox and no provider key is stored (founder decision, 2026-12-06).

Already in the repo (verified in code): a remote MCP at `/mcp` (`src/routes/mcp/+server.ts`, `src/lib/server/mcp/http.ts`) with OAuth 2.1, PKCE S256, DCR (`/oauth/register`), audience-bound tokens (`resourceOf` = `${origin}/mcp`), scope `mcp`, 1 h access / 30 d refresh, and 8 tools (`list_projects`, `project_activity`, `read_file`, `edit_file`, `open_project`, `selection`, `changes`, `screenshot`). Local stdio MCP is `npx/src/mcp/*`; it stays. `Caller` carries `editOrgIds`. Missing: sandbox tools, audit log, safety rules, the chat panel as agent window.

The env vars branch `feat/cloud-env-vars` exists locally with no commits beyond `dev`; the spec assumes a per-project encrypted, write-only store injected per command (cloud-remote-sandbox section 9).

## 2. First-run UX (priority)

Feega competes with tools that ship a built-in agent. Since the agent lives elsewhere, the connect step is the product. Targets:

- Zero to first AI edit in under 60 s, at most 2 clicks inside Feega: click "Connect Claude.ai", confirm in Claude (the dialog arrives prefilled), sign in to Feega once (OAuth consent), then type in Claude.
- ONE primary action in the empty chat on every device: "Connect Claude.ai". Secondary: "Connect your local agent" (desktop). Nothing else competes.
- Desktop: the button opens the prefilled deep link in a new tab. Phone: the same link opens Claude.ai or the app; on a desktop editor the panel also shows a QR so a phone can connect.
- Once connected, the panel never shows the setup again: it shows the agent state ("Connected: Claude, idle") and a "Copy a first prompt" row: suggestions from the open page ("make the hero headline shorter", "change the button colour to the brand orange"). One click copies the prompt with the project name, ready to paste in Claude; "Open Claude" jumps there. We cannot inject text into Claude.ai, and the spec does not pretend to.
- The chat panel is never dead: before connect it has the button and the suggestions; after, live steps.
- Errors are actionable: "Connector added but not signed in. Sign in to Feega" (link); "Claude cannot reach the project: sandbox asleep, waking (6 s)"; "You need edit rights on this project"; "Agent paused by you. Resume".
- Phone, after the first connect: nothing to set up again; any Claude chat can say "wake my project and shorten the hero".

```
Empty chat (every device)                    Connected, idle
+--------------------------------------+     +--------------------------------------+
| Let Claude edit this page            |     | * Claude connected          [Pause]  |
|                                      |     |   waiting for you  [Open Claude]     |
| [ Connect Claude.ai ]   <- primary   |     | Copy a first prompt:                 |
|  Connect your local agent            |     |  ( make the hero headline shorter )  |
|                                      |     |  ( button colour to brand orange  )  |
| Phone? scan  [QR]                    |     +--------------------------------------+
| You confirm once in Claude, then     |
| just talk to it.                     |     Live steps (conversation is in Claude)
+--------------------------------------+     +--------------------------------------+
                                             | * Claude is working...      [Pause]  |
After "Connect": Claude opens with           |  v read src/Hero.svelte              |
 the connector pre-filled -> [Add]           |  v edited src/Hero.svelte  [Undo]    |
 -> sign in to Feega -> panel flips          |     "Shortened the headline to 5 w." |
 to "Connected, idle".                       |  v ran: npm run check  ok            |
                                             | (canvas updates as each step lands)  |
                                             +--------------------------------------+
```

Benchmark (public docs): Lovable's dashboard starts at the prompt box, Build selected by default ([getting started](https://docs.lovable.dev/introduction/getting-started), [modes](https://docs.lovable.dev/features/modes)). Bolt needs no install; sign up and prompt ([quickstart](https://support.bolt.new/get-started/quickstart)). Both have the agent in the tool: zero setup. Feega cannot match zero setup on the first run; it must make the one-time connect take under 30 s and then beat them on what they cannot do: the agent the user already pays for and trusts (Claude on the phone), edits in the real repo with undo, no tokens bought from Feega.

### 2.1 The chat panel as a live window on the agent

The conversation lives in Claude.ai; the panel mirrors actions, not words.

1. Every MCP tool call writes a row to `agent_actions` (section 7) before returning: user, client name (from the OAuth client, "Claude"), project, tool, a human `label` ("edited src/Hero.svelte"), the agent's one-line `summary` (required input on every write tool, so steps explain themselves), status running/done/failed/blocked, undo payload.
2. The Cloud shell on oh.feega.app (not the sandbox iframe) subscribes to Supabase Realtime for rows of that project. RLS via `auth_org_ids()` decides who sees them; the existing room uses a private channel (`src/lib/cloud/client/room.ts`), same pattern. Whether `postgres_changes` or a server broadcast fits is decided in phase 1; the server writing a broadcast beside the row is the fallback. UNVERIFIED which.
3. The panel renders rows as compact steps, newest at the bottom, running ones with a spinner, then done. File edits land on the canvas through the dev server's hot reload, so the user sees the change as the step flips to done.
4. Undo per step: `POST /api/cloud/agent/undo { action }` applies the stored undo payload (previous content hash and bytes, or `git checkout`) with `provider.write`, only if the file still matches the content the agent wrote; otherwise the step says "changed since, review in Changes" instead of overwriting. Undo writes its own row ("undone") so Claude's next `changes` call sees it. Commands have no undo; the row says so.
5. Pause: a flag on the grant; while paused every tool returns a refusal text ("Paused by the user in Feega") and the panel shows Resume. Disconnect revokes the token.
6. Presence: the panel header shows connected client and last tool call time; no call for 5 min reads "idle".

## 3. User flows

1. Phone: open the project in Cloud (or ask Claude "open my project"), tap the link/QR in the panel, Claude opens prefilled (`https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp`, [format](https://claude.com/docs/connectors/building/directory-vs-custom); the user must confirm and sign in), then talks to Claude. Steps stream into any open Cloud tab.
2. Desktop, Claude.ai: same button, same link.
3. Desktop, local agent: "Connect your local agent" runs the existing setup (`npx/src/mcp/editors.ts`) for the stdio MCP; the same sandbox tools and the same step stream, because they write the same audit rows.

## 4. Tools

Levels: R read, W write files, X execute, A admin (spend, secrets, git remote). Every tool takes `project`; all are per-user and need edit rights except R (member).

| Tool | Inputs | Output | Level |
|---|---|---|---|
| `sandbox_status` | project | state, deadline, dev server up/down, url | R |
| `sandbox_start` / `sandbox_pause` | project | state | A (spend; caps apply) |
| `list_files`, `search_files` | project, path/glob, query | paths, matches (capped) | R |
| `read_file` (exists) | project, path | text | R |
| `edit_file` (exists) | project, path, old/new or content | applied diff | W |
| `create_file`, `delete_file` | project, path (, content) | ok | W |
| `run_command` | project, cmd, timeout | streamed output, exit code | X |
| `dev_server` | project, action status/restart/logs | status, log tail | X |
| `env_list` | project | keys only | R |
| `env_set`, `env_delete` | project, key (, value) | ok; value never echoed or readable | A |
| `selection`, `screenshot`, `changes` (exist) | project | as today | R |
| `visual_edit` | project, selector/source loc, style or text patch | applied diff | W |
| `share_link` | project, role | Live link | A |
| `git_diff`, `git_commit`, `open_pr` | project (, message, title) | diff, sha, PR url | R / W / A |
| `audit_recent` | project, n | last actions | R |

## 5. Auth model

- Reuse `/oauth/*`: DCR and S256 are in place. Claude documents DCR and CIMD, callback `https://claude.ai/api/mcp/auth_callback`, a required `401` with `resource_metadata`, `resource` equal to the URL the user enters, first `authorization_servers` entry only, 10 s endpoint limit ([auth](https://claude.com/docs/connectors/building/authentication)). Spec basis: [MCP authorization](https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization) (PKCE, RFC 9728 metadata, RFC 8707 audience, short tokens, rotating refresh).
- Add scopes `sandbox:read`, `sandbox:write`, `sandbox:exec`, `sandbox:admin`; the consent screen lists them; each tool checks scope plus `Caller.editOrgIds` plus `planOf`. Read-only grant is possible.
- Per user, never a shared key. `feega_` API keys keep working for stdio only, not for sandbox tools. Revoke in `/app/settings` (and the existing revoke endpoint).
- No provider keys are stored. Project env vars (write-only, encrypted) are the only secrets Feega holds for the agent.
- Claude.ai connectors: no secret enters Feega beyond the Feega-issued token; the agent never sees env values.

## 6. Mapping to existing code; host release vs web-only

Existing: `SandboxProvider.run(name, {cmd,args,env,cwd,detached})` returns `{exitCode,stdout,stderr}` after completion; `write(name,path,content)`; `bootstrap.ts` owns the dev server scripts, `/vercel/feega.log`, `/vercel/boot.log`, pid file; `service.ts` has wake/stop/CAS state, caps; `placesOf` + `relayAsker` reach the host (20 s `ASK_TIMEOUT_MS`, kinds Selection, Changes, Screenshot, ReadFile, WriteFile).

| Tools | Path | Release |
|---|---|---|
| status, start, pause | `service.ts` | web only |
| list/search/read/create/delete, edit | `provider.run` (find, grep, cat) and `write` | web only |
| run_command, dev_server | `provider.run`; long ones `detached` plus log tail polling | web only; true streaming needs a `runStream` on the port (UNVERIFIED that the Vercel SDK exposes log streams) |
| env_* | per-project encrypted table, injected per `run` | web only (needs the env-vars migration) |
| git_diff/commit/open_pr | `pull()` in `cloud-vm/api.ts` plus brokered GitHub token | web only |
| screenshot, selection, changes, visual_edit, share_link | relay `/ask`; `AskKind` additions (`Search`, `ApplyEdit`) and `host-answers.ts`, `gate.ts` | host npm release (`feega`), plus a rebuilt base snapshot (`npm run sandbox:base`) |

Caveat: file writes through `provider.write` bypass the host edit journal, so Undo for those steps comes from the audit log (stored previous content) or `git`, not the host. Writes via the host (`AskKind.WriteFile`) keep the journal and are preferred when a session is live. MCP responses on `/mcp` today use `enableJsonResponse: true`; streaming `run_command` needs the SSE response mode and a serverless duration limit check (UNVERIFIED).

## 7. Safety and limits

- Audit log: one row per tool call (user, client, project, tool, args with secrets redacted, result code, undo payload, time). Table `agent_actions` with `org_id` and RLS via `auth_org_ids()`; written by the server (declared in `service-role-uses.ts`). Shown in the editor as the step rows and a "History" list.
- Destructive commands: a deny table next to the model (`rm -rf` outside the app dir, `git push --force`, `git reset --hard`, `curl | sh`, writes to `/vercel/feegahost`, reading env files). Blocked ones return a reason; "confirm" ones return a confirmation id the user approves in the editor before the next call. One table, no scattered `if`s.
- Env values: write-only; `run_command` output is scrubbed of stored values; `printenv`/`.env` reads are on the deny table (best effort; the project's own code can still read them, as in section 9 of the base spec).
- Spend: tools obey org caps, `MAX_SESSION`, idle lease; MCP never extends the lease (base spec 3.2) but `sandbox_start` counts toward the open limit; per-user rate limit per tool; per-client request cap.
- Prompt injection: tool results are data; web-fetched or repo text cannot grant scopes; `admin` tools always need an in-editor confirmation.

## 8. Terms finding (why connector only)

Primary sources: [Consumer Terms](https://www.anthropic.com/legal/consumer-terms), [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

- Allowed: the Claude.ai connector. Anthropic's own client calls our MCP server; Feega never touches a Claude login or key.
- Not allowed: offering Claude.ai login in our app, or routing requests through a user's plan credentials. Docs: Anthropic "does not permit third-party developers to offer Claude.ai login", and developers "may not collect, store, or intermediate" Claude credentials.
- Out of scope by founder decision: any agent CLI in the sandbox and any user API key path. The user's Claude account is used only inside Anthropic's own app.
- Check before launch: Anthropic reviews connectors for the directory, not for custom ones; a custom connector needs no approval ([add by URL](https://claude.com/docs/connectors/custom/add-unlisted)). Listing in the directory is optional and later.

## 9. Phases (each shippable)

1. Smallest useful slice, web only, no host release: connect flow, OAuth scopes, audit table, panel with connect state and live steps and Undo; tools `sandbox_status`, `sandbox_start`, `list_files`, `search_files`, `read_file`, `edit_file` (with `summary`), `create_file`, `run_command` (non-streamed, tail, 60 s cap, deny table), `dev_server` (status, restart, logs), `screenshot`. Acceptance: from a phone with the connector added, Claude wakes a project and shortens the hero headline; the editor tab shows the steps and the new headline; Undo restores it; connect from empty chat takes under 60 s.
2. Env vars (list/set/delete, write-only), git (diff, commit, open PR), share link, confirmation flow for risky commands, streaming command output.
3. Host release: `visual_edit`, `Search`, `ApplyEdit` (`AskKind`), writes through the host journal; rebuilt base snapshot.
4. Local agent in the panel: "Connect your local agent" with the same live steps; Anthropic directory listing if wanted.

## 10. Open questions for the founder

1. Phase 1 writes bypass the host undo journal. Accept audit-log undo, or hold for a host release?
2. Is "copy a first prompt, then paste in Claude" acceptable as the suggestion mechanism (we cannot prefill Claude chat)? It adds one step to the under-60 s target.
3. Which commands need confirmation vs block outright (package installs, network calls)? Confirmation happens in the Feega panel, so the agent waits on the user.
4. Audit rows and redacted args: keep 30 days or forever?
5. Free plan: Claude Free allows one custom connector; do sandbox tools gate on Cloud plan only?
6. Should Pause be per project or per connection?
7. Directory listing with Anthropic (more trust, a review) now or after launch?

## 11. Telemetry (add to `EVENTS` and the `usage_event_kinds` registry)

Server: `mcp_connect_started`, `mcp_connect_done` (client, scopes), `mcp_tool_call` and `mcp_session` (exist; add tool, level, ms, result), `mcp_tool_blocked`, `mcp_tool_confirmed`, `agent_step_undone` (ok or conflict), `agent_paused`, `agent_first_edit` (ms from first panel view to first applied edit, clicks).
Client: `agent_setup_shown`, `agent_connect_clicked` (desktop link, QR, local agent), `agent_prompt_copied`, `agent_panel_state` (connected, idle, working). Stats: time to first AI edit p50/p90, share under 60 s, drop-off between click, Claude dialog and Feega sign-in, tool error rate, undo rate, blocked-command rate, spend per agent session.

## Sources

- https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization
- https://claude.com/docs/connectors/building/authentication
- https://claude.com/docs/connectors/custom/add-unlisted
- https://claude.com/docs/connectors/building/directory-vs-custom (deep link format)
- https://www.anthropic.com/legal/consumer-terms
- https://code.claude.com/docs/en/legal-and-compliance
- https://docs.lovable.dev/introduction/getting-started, https://support.bolt.new/get-started/quickstart
