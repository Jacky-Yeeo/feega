# Feega remote MCP: an AI agent drives a Cloud sandbox

Status: draft for approval, 2026-12-06. Spec only, no code. Companion to `docs/specs/cloud-remote-sandbox.md`.

## 1. Goal

The AI in Feega Cloud is the remote MCP and nothing else: an agent the user already has (Claude.ai on phone, web or desktop, or a local agent on desktop) edits a Cloud project end to end. The conversation lives in the agent's app. The Cloud chat panel is the window onto what the agent does. No agent CLI runs in the sandbox and no provider key is stored (founder decisions, 2026-12-06).

Architecture (founder-approved): Claude.ai, then remote MCP (`oh.feega.app/mcp`), then the relay (Cloudflare Durable Object, `relay/src/*`), then the existing host WebSocket, then the Feega host in the sandbox. The MCP is a participant of the share session with role `agent`; every file tool is a host operation, so it goes through the host's undo journal and shows on every open canvas.

Already in the repo (verified in code):
- `/mcp` with OAuth 2.1, PKCE S256, DCR, audience-bound tokens, scope `mcp` (`src/lib/server/mcp/http.ts`, `oauth.ts`); 8 tools (`tools.ts`).
- Relay `POST /ask?kind=` (`relay/src/index.ts` `ask()`): verifies an `agent` token with `ask` claim equal to the kind, forwards to the session DO (`Session.askHost`, `relay/src/session.ts`), which sends `FrameType.Ask` on the host socket and awaits `FrameType.Answer` (20 s timeout, `MAX_OPEN_ASKS = 32`). `relayAsker` (`src/lib/server/mcp/relay-ask.ts`) mints the 60 s token.
- Host side: `hostAnswers` (`inspect/src/host/share/host-answers.ts`, table `ANSWERS: Record<AskKind, Answer>`) for `Selection`, `Changes`, `Screenshot`, `ReadFile`, `WriteFile`. `WriteFile` calls `agentWrote(..., REMOTE_AGENT)` in `inspect/src/host/session.ts`, which runs `edits.agentWrite` (the undo journal), `postHistory()` and `ToView.RemoteWrite`. So edit-with-undo through the host already works for whole-file writes.
- Local stdio MCP (`npx/src/mcp/*`) stays.

So the relay RPC is an extension of `/ask`, not a new transport: more kinds, per-kind limits, a poll pattern for long commands, and the agent shown as a participant.

The env vars branch `feat/cloud-env-vars` exists locally with no commits beyond `dev`; env vars stay web-side (section 6).

## 2. First-run UX (priority)

Feega competes with tools that ship a built-in agent. Since the agent lives elsewhere, the connect step is the product. Targets:

- Zero to first AI edit in under 60 s, at most 2 clicks inside Feega: click "Connect Claude.ai", confirm in Claude (the dialog arrives prefilled), sign in to Feega once (OAuth consent), then type in Claude.
- Promise, shown in the empty chat and the connect dialog copy: "Feega charges EUR 0 for AI. Use the AI you already pay for: Claude today, others later." Facts, verified in Anthropic's docs ([add by URL](https://claude.com/docs/connectors/custom/add-unlisted)): custom connectors work on Free, Pro, Max, Ultra, Team and Enterprise; "On the Free plan, you can add one custom connector", so a free Claude user can connect Feega, within Claude's own usage limits (those limits are Anthropic's, not ours, and the copy says so). The promise covers AI only: Cloud sandbox time stays on the Feega plan and its caps. On Team and Enterprise an Owner adds the connector for the organisation, so a member cannot connect alone; the panel says "ask your Claude owner to add Feega" with the admin deep link (`/admin-settings/connectors?modal=add-custom-connector...`).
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

The conversation lives in Claude.ai; the panel mirrors actions, not words. The agent is a participant like a teammate.

1. Presence: the relay session lists the agent in `Presence` (a `Present` entry with a new `agent: true` marker and the client name, "Claude"), while it has made a call in the last 5 min. The panel header shows it like a collaborator; the canvas can show its last touched file.
2. Steps come from the host journal: each write the agent makes already produces a journal step (`edits.agentWrite`) and a `ToView.RemoteWrite` message. The panel renders `edits.history()` rows by agent as compact steps, with the agent's one-line `summary` (required input on write tools, carried in the ask args and stored on the step). Commands and other non-file tools are posted as a new `ToView.AgentStep { id, tool, label, status }` from the host, so everything arrives on the editor's existing channel, in order, with no second pipe.
3. Undo per step: the existing `undoThrough(id)` in `file-edits.ts`. Real undo, real conflict handling (replay refuses if the file moved), the same code the user's own Undo button uses. Commands have no undo; the row says so.
4. Pause: `ToHost.AgentPause` sets a host flag; while paused every agent ask is answered with an error "Paused by the user". Disconnect revokes the OAuth grant (token revoked at the web app; relay tokens last 60 s).
5. Messages: `feega_say` is an ask kind `Say { text, kind }` with a row in `AGENT_RULES` (level W, not journaled, short timeout). The host posts it as `ToView.AgentStep { kind: message, say: note|question|done, text }`, so it arrives in the same ordered timeline as the file and command steps, on every open editor. The panel renders plain text with light markdown only (bold, italic, inline code, links, lists; no HTML, no images, links open with `rel=noopener`), as a bubble tagged with the agent name; `question` is styled as a prompt with a hint "answer in Claude" (the reply goes to Claude, not here), `done` closes the run with a summary. Limits: 1,000 characters per message, 6 messages per minute and 40 per session per agent, enforced in the relay (`AGENT_RULES.rate`) and again on the host; over the limit the tool returns an error telling Claude to be briefer. The tool description tells Claude: "Keep the user informed in the Feega editor: say a note at the start of a task, when you ask a question, and when you finish. Keep each message to one or two sentences. Do not repeat what the step rows already show."
6. Canvas: file edits hot reload through the dev server, so all open canvases update as the step flips to done.

## 3. User flows

1. Phone: open the project in Cloud (or ask Claude "open my project"), tap the link/QR in the panel, Claude opens prefilled (`https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp`, [format](https://claude.com/docs/connectors/building/directory-vs-custom); the user must confirm and sign in), then talks to Claude. Steps stream into any open Cloud tab.
2. Desktop, Claude.ai: same button, same link.
3. Desktop, local agent: "Connect your local agent" runs the existing setup (`npx/src/mcp/editors.ts`) for the stdio MCP; the same tools, the same host operations and the same step stream.

## 4. Tools

Levels: R read, W write files, X execute, A admin (spend, secrets, remote). Per-user; all but R need edit rights on the project. Names are final MCP names; each maps to an `AskKind` (section 6).

| Tool | Inputs | Output | Level |
|---|---|---|---|
| `sandbox_status` | project | state, deadline, dev server, url | R |
| `sandbox_start` / `sandbox_pause` | project | state | A |
| `list_files`, `search_files` | project, path/glob, query | paths, matches (capped) | R |
| `read_file` (exists) | project, path | text | R |
| `edit_file` (exists; becomes host op) | project, path, old/new or content, summary | applied diff, step id | W |
| `create_file`, `delete_file` | project, path (, content), summary | step id | W |
| `run_command` | project, cmd, timeout | output chunks, exit code | X |
| `dev_server` | project, status / restart / logs | status, log tail | X |
| `selection`, `changes`, `screenshot` (exist) | project | as today | R |
| `visual_edit` | project, source location, style or text patch, summary | applied diff, step id | W |
| `undo` | project, step id | result | W |
| `git_diff`, `git_commit`, `open_pr` | project (, message, title) | diff, sha, PR url | R / W / A |
| `env_list` | project | keys only | R |
| `env_set`, `env_delete` | project, key (, value) | ok; value never echoed | A |
| `feega_say` | project, text (plain, light markdown), kind `note`, `question` or `done` | ok, and the user's reply when kind is `question` and one arrives (never blocks) | W |
| `audit_recent` | project, n | last actions | R |

## 5. Auth model

- OAuth at `/mcp` is reused (DCR, S256, `resource` audience). Claude's requirements: `401` with `resource_metadata`, `resource` equal to the URL entered, first `authorization_servers` entry, 10 s endpoint limit, callback `https://claude.ai/api/mcp/auth_callback` ([auth](https://claude.com/docs/connectors/building/authentication)). Spec: [MCP authorization](https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization).
- Scopes `sandbox:read`, `sandbox:write`, `sandbox:exec`, `sandbox:admin` on the consent screen.
- After the OAuth check the web app mints a relay agent token per call: `signToken({ sid, role: 'agent', sub: userId, org, exp: now + 60, ask: kind, aud: Audience.Agent, lvl })`, as `relayAsker` does today. New claim `lvl` (R/W/X) from the granted scopes. Per user, per session, TTL 60 s; the relay never sees the OAuth token.
- Role check lives in three places that read one table: the relay `ask()` (role `agent`, `ask === kind`, `lvl` allows the kind), `questionOf` in `packages/share-protocol/src/ask.ts` (args shape, `guardedPath`), and the host `hostAnswers` (refuses a kind the table does not give the agent level; the host trusts nothing it is not told by the table).
- Agent permissions in one table: `AGENT_RULES: Record<AskKind, { level: Level; args: Needs; timeoutMs: number; journaled: boolean; rate: { perMinute: number; perSession: number } }>` in `packages/share-protocol/src/ask.ts`. It replaces `NEEDS` and is imported by relay, host and web, so a new tool is one row. The agent's visibility in the editor channel is declared beside `VIEW_RULES` in `inspect/src/host/share/view-filter.ts` (new `ToView.AgentStep`, `RemoteWrite` already there: shown to everyone).
- `feega_` API keys stay stdio-only. No provider keys are stored. Revoke in `/app/settings`.

## 6. Mapping to code, and what ships where

**Relay (Cloudflare deploy, `relay/`)**
- `index.ts` `ask()`: check `lvl` against `AGENT_RULES`; accept a longer body (`MAX_BODY_BYTES` exists); keep `POST /ask`. Add `Route.Agent` only if kinds outgrow `/ask`; not needed in phase 1.
- `session.ts` `askHost`: per-kind timeout from `AGENT_RULES` (20 s default stays for reads; commands use start/poll, below); `agent` entry in presence.
- Long commands without long sockets on Vercel: `ExecStart { cmd }` returns `{ id }` within the 20 s ask limit; `ExecRead { id, after }` returns the next output chunk and `done`. The MCP tool polls `ExecRead` and emits MCP progress notifications; each poll is a short HTTP call, so Vercel functions hold nothing open. Output cap per command and per chunk; deny table (below) is checked on the host before spawn.

**Host (npm release of `feega`, plus a rebuilt base snapshot, `npm run sandbox:base`)**
- `AskKind` additions: `Say`, `ListFiles`, `SearchFiles`, `CreateFile`, `DeleteFile`, `ExecStart`, `ExecRead`, `DevServer`, `VisualEdit`, `Undo`, `GitDiff`, `GitCommit`, `GitPr`, `Status`; rows in `ANSWERS` (`host-answers.ts`) and `HostFacts` (`session.ts` wiring, `contained-files.ts` for path safety).
- Edits via `agentWrote` / `edits.agentWrite`; `VisualEdit` reuses the existing visual edit pipeline (`ToHost.Edit`); `Undo` calls `undoThrough`.
- `ToView.AgentStep`, `ToHost.AgentPause`, deny table next to `ANSWERS`.

**Web only (no host release)**
- `/mcp` tools (`tools.ts`) turned into asks; scopes and `lvl` claim; `sandbox_start` / wake-and-wait; env tools through the env API (set and delete only, values write-only, injected per command by the host's env, never returned); `audit_recent`.
- Wake: if the sandbox is paused, the first tool calls the existing open/status flow (`/api/cloud/sandbox/open`, `status`) and waits (poll 1.5 s, cap 90 s, message "waking, about 6 s" while waiting); caps and plan apply. The MCP never extends the lease.
- Audit table `agent_actions` (history only, not the undo source): written by the web app after each ask returns (user, client, project, tool, redacted args, result); `org_id`, RLS `auth_org_ids()`; declared in `service-role-uses.ts`. The relay does not write to the database.
- Cloud panel (`/s/[id]` shell and editor webview): presence, steps, undo, pause, connect state.

Version skew: a host without a new kind answers "unknown question"; the web app maps that to "update the project's host; redeploy the sandbox base" and keeps working for older kinds.

## 7. Safety and limits

- Deny and confirm table (one place, beside `ANSWERS`): `rm -rf` outside the app dir, `git push --force`, `git reset --hard`, `curl | sh`, reads of env files, writes under the host dir. Blocked returns a reason; "confirm" kinds return a confirmation id the user approves in the panel before the agent retries (the host holds the pending ask).
- Env values: write-only; command output is scrubbed of stored values; the project's own code can still read them (base spec section 9).
- Spend: org caps, `MAX_SESSION`, idle lease; wake counts toward the open limit; per-user rate limit per tool and `MAX_OPEN_ASKS` per session.
- Relay isolation: token is per session; an agent cannot address another `sid`; output and file sizes capped (`MAX_FILE_CHARS`, `MAX_PNG_CHARS`).
- Prompt injection: tool results are data; `admin` tools always need an in-panel confirmation.

## 8. Terms finding (why connector only)

Primary sources: [Consumer Terms](https://www.anthropic.com/legal/consumer-terms), [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

- Allowed: the Claude.ai connector. Anthropic's own client calls our MCP server; Feega never touches a Claude login or key.
- Not allowed: offering Claude.ai login in our app, or routing requests through a user's plan credentials. Docs: Anthropic "does not permit third-party developers to offer Claude.ai login", and developers "may not collect, store, or intermediate" Claude credentials.
- Out of scope by founder decision: any agent CLI in the sandbox and any user API key path.
- A custom connector needs no Anthropic approval ([add by URL](https://claude.com/docs/connectors/custom/add-unlisted)); directory listing is optional and later.

## 9. Phases (each shippable)

0. Relay and host groundwork: `AGENT_RULES` table replacing `NEEDS`, `lvl` claim, per-kind timeouts, presence entry. Relay deploy first (backward compatible), then host release.
1. Smallest useful slice: from a phone with the connector added, Claude wakes the project, shortens the hero headline, the user sees it live on the canvas and undoes it.
   - Relay deploy: `lvl` check, `AGENT_RULES` timeouts, agent presence.
   - Host release: `Say` (with `ToView.AgentStep` kind message), `Status`, `ListFiles`, `SearchFiles` (small), `ReadFile`/`WriteFile` (exist) with `summary` on the step, `Undo`, `ToView.AgentStep`, `AgentPause`; `Screenshot` (exists).
   - Web: scopes, wake-and-wait, tools `feega_say`, `sandbox_status`, `sandbox_start`, `list_files`, `search_files`, `read_file`, `edit_file`, `undo`, `screenshot`; panel with connect state, presence, a timeline of steps and messages, Undo, Pause, and the EUR 0 AI copy; audit table; deep link and QR; suggested prompts.
2. Commands and dev server: `ExecStart`/`ExecRead`, `DevServer`, deny table, streamed output via progress notifications; `create_file`, `delete_file`.
3. Git and env vars: `GitDiff`, `GitCommit`, `GitPr` (host release); env API tools (web only); confirmation flow; share link.
4. Editor tools: `VisualEdit`; local agent in the panel with the same steps; directory listing if wanted.

Releases: relay deploy in phases 0, 1 and 2 (small), host `feega` npm release in phases 1, 2, 3 and 4, web deploy every phase. A sandbox picks up a new host only after a base snapshot rebuild and per-project reinstall of the pinned host (`HOST_PACKAGE` marker), so older sandboxes lag; the version-skew message above covers it.

## 10. Open questions for the founder

1. Command streaming by start and poll (no long socket) is my design. Acceptable latency of about 1 s per chunk, or do you want a WebSocket from the relay to the MCP later?
2. Agent edits that conflict with a human typing at the same moment: the existing journal replay rule applies (the agent's write is refused if the file moved). Should the agent instead retry automatically once?
3. "Copy a first prompt, then paste in Claude" as the suggestion mechanism (we cannot prefill Claude chat). OK, given it adds one step?
4. Which commands need confirmation vs block outright (package installs, network calls)? Confirmation is in the panel, so the agent waits on a human.
5. Audit rows and redacted args: keep 30 days or forever?
6. Pause per project or per connection?
7. Sandbox base rebuild and host reinstall policy for existing projects after each host release: reinstall on next wake (my recommendation) or only on user action?
8. Free plan: Claude Free allows one custom connector, so free Claude users can connect. Do sandbox tools gate on Cloud plan only? And on Team and Enterprise, only an Owner can add the connector: is the "ask your Claude owner" path enough?
9. Directory listing with Anthropic now or after launch?

## 11. Telemetry (add to `EVENTS` and the `usage_event_kinds` registry)

Server: `mcp_connect_started`, `mcp_connect_done` (client, scopes), `mcp_tool_call` and `mcp_session` (exist; add tool, level, ms, result), `mcp_tool_blocked`, `mcp_tool_confirmed`, `mcp_host_outdated` (kind unknown to the host), `mcp_wake_waited` (ms), `agent_step_undone` (ok or conflict), `agent_paused`, `agent_first_edit` (ms from first panel view to first applied edit, clicks).
Client: `agent_setup_shown`, `agent_connect_clicked` (desktop link, QR, local agent), `agent_prompt_copied`, `agent_panel_state` (connected, idle, working). Server: `agent_say` (kind, length, rate-limited yes/no). Stats: time to first AI edit p50/p90, share under 60 s, drop-off between click, Claude dialog and Feega sign-in, ask latency per kind, ask timeouts, undo rate, blocked-command rate.

## Sources

- https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization
- https://claude.com/docs/connectors/building/authentication
- https://claude.com/docs/connectors/custom/add-unlisted
- https://claude.com/docs/connectors/building/directory-vs-custom (deep link format)
- https://www.anthropic.com/legal/consumer-terms
- https://code.claude.com/docs/en/legal-and-compliance
- https://docs.lovable.dev/introduction/getting-started, https://support.bolt.new/get-started/quickstart
