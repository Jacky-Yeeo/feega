# Feega remote MCP: an AI agent drives a Cloud sandbox

Status: draft for approval, 2026-12-06. Spec only, no code. Companion to `docs/specs/cloud-remote-sandbox.md`.

## 1. Goal

An AI agent the user already has (Claude.ai on the phone or web, a local agent, or Claude Code or Codex inside the sandbox with the user's own key) edits a Feega Cloud project end to end: files, commands, dev server, env vars, sandbox lifecycle, editor, git. The user watches it live in the editor, can undo any step, and never hands Feega a Claude login.

Already in the repo (verified in code): a remote MCP at `/mcp` (`src/routes/mcp/+server.ts`, `src/lib/server/mcp/http.ts`) with OAuth 2.1, PKCE S256, DCR (`/oauth/register`), audience-bound tokens (`resourceOf` = `${origin}/mcp`), scope `mcp`, 1 h access / 30 d refresh, and 8 tools (`list_projects`, `project_activity`, `read_file`, `edit_file`, `open_project`, `selection`, `changes`, `screenshot`). Local stdio MCP is `npx/src/mcp/*`; it stays. `Caller` carries `editOrgIds`. What is missing: sandbox tools, an audit log, safety rules, the chat-panel onboarding.

The env vars branch `feat/cloud-env-vars` exists locally with no commits beyond `dev`; nothing to build on yet. The spec assumes a per-project encrypted store, write-only, injected per command (cloud-remote-sandbox section 9).

## 2. First-run AI setup UX (priority)

Feega competes with tools that ship a built-in agent. Targets:

- Zero to first AI edit in under 60 s, at most 2 clicks.
- The default path picks itself. Order: a saved key (Anthropic, OpenAI, OpenRouter) is used; else a connected local agent; else Claude.ai connector if already added; else the empty chat shows ONE primary button, alternatives secondary. Primary is "Connect Claude.ai" on phone, "Use your API key" on desktop (fastest to a streamed answer; the connector needs a second app).
- The chat is never empty. Suggested first prompts come from the open page (route, selected element, hero text read from the source map): "make the hero headline shorter", "change the button colour to the brand orange". One click sends one.
- Streaming and visibility: replies stream; edits appear live on the canvas; each agent action is a compact step row (file edited, command run) with Undo. Steps come from the audit log (section 6), so MCP and in-sandbox agents render the same rows.
- Errors are actionable, never raw API text: "Key invalid. Paste it again" with the field focused; "Out of credit on your OpenAI account. Open billing"; "Sandbox asleep. Waking (6 s)".
- Mobile: add the connector once; after that the phone needs nothing. The Cloud editor shows a QR and a link that opens Claude.ai with the connector pre-filled (verified, below).

```
Empty chat (desktop)                         Key paste
+--------------------------------------+     +--------------------------------------+
| Ask Feega to change this page        |     | Paste your Anthropic key             |
|                                      |     | [ sk-ant-...____________ ] [Save]    |
| [ Use your API key ]  <- primary     |     | Encrypted. Never shown again.        |
|  Connect Claude.ai  Connect local    |     | Get a key -> console.anthropic.com   |
|                                      |     | ! Invalid key. Paste it again.       |
| Try:                                 |     +--------------------------------------+
|  ( make the hero headline shorter )  |
|  ( button colour to brand orange  )  |     Streamed edit
|  ( add a pricing section          )  |     +--------------------------------------+
| [ message...                  Send ] |     | you: shorten the hero headline       |
+--------------------------------------+     | Shortening it to 5 words...|         |
                                             |  v edited src/Hero.svelte   [Undo]   |
                                             |  v ran: npm run check  ok   [Undo]   |
                                             | (canvas updates as each step lands)  |
                                             +--------------------------------------+
```

Benchmark (public docs): Lovable's dashboard starts with the prompt box, Build selected by default, and remembers the mode ([getting started](https://docs.lovable.dev/introduction/getting-started), [modes](https://docs.lovable.dev/features/modes)). Bolt needs no install; sign up and prompt, with a token balance and free code-view edits ([quickstart](https://support.bolt.new/get-started/quickstart), [FAQ](https://support.bolt.new/concepts/faq)). Both have the agent built in: zero setup, one box. Feega must match that for anyone with a saved key or connected agent (zero clicks), and beat it on three things they cannot do: your own model and key at your cost, an agent from another app (Claude.ai on the phone), and edits that land in your real repo with undo.

## 3. User flows

1. Phone via Claude.ai. Cloud editor shows QR/link to `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp`. User confirms in Claude, signs in to Feega once (OAuth), then says "wake my project and shorten the hero". Tools run; the editor, if open, shows the steps.
2. Desktop via local agent. "Connect your local agent" runs the existing editor setup (`npx/src/mcp/editors.ts`) for stdio; the agent uses the same tool names via cloud tools.
3. API key in chat. Key pasted, encrypted server side, injected per command into the sandbox; Claude Code or Codex runs there; steps stream into the chat.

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
- Provider API keys (Anthropic/OpenAI/OpenRouter): AES-GCM with a server key, write-only, per user; injected as env on the single command, never in the snapshot.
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

## 8. Terms finding: Claude subscription in our sandbox

Primary sources: [Consumer Terms](https://www.anthropic.com/legal/consumer-terms), [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

- Allowed: API key. Consumer Terms bar access "through automated or non-human means" except "via an Anthropic API Key" or where Anthropic permits. Developers building products "should use API key authentication".
- Allowed: the Claude.ai connector. It is Anthropic's own client calling our MCP server; we never touch a Claude login.
- Not allowed: Feega offering "Claude.ai login" or routing requests through a user's plan credentials. Docs: Anthropic "does not permit third-party developers to offer Claude.ai login", and developers "may not collect, store, or intermediate" Claude credentials.
- Narrow path, allowed only with conditions: hosted Claude Code. Running it in sandboxes "requires agreeing to our Commercial Terms". The binary "must not be modified". Docs say this does not prevent a user "signing in to the unmodified Claude Code binary with their own Claude subscription", "including where a platform hosts Claude Code". Conflict to resolve: the login token would sit on the sandbox disk (and snapshot), which may count as storing. Not shipped until Anthropic confirms in writing (open question 1). Codex and OpenAI terms were not researched here (UNVERIFIED).

## 9. Phases (each shippable)

1. Smallest useful slice (web only, no host release): Claude.ai connector flow works end to end with `sandbox_status`, `sandbox_start`, `list_files`, `search_files`, `read_file`, `edit_file`, `create_file`, `run_command` (non-streamed, tail, 60 s cap, deny table), `dev_server` (status, restart, logs), `screenshot`; scopes, audit log table and step rows in the Cloud chat; empty-chat state with "Connect Claude.ai", QR/link, and page-based suggested prompts. Acceptance: from a phone, a project is woken and its hero headline shortened, visible in the editor, with Undo.
2. Env vars (list/set/delete, write-only), git (diff, commit, open PR), share link, confirmations for destructive commands, streaming output.
3. API key mode: encrypted key store, Claude Code/Codex in the sandbox, key-paste step, actionable errors; host release for `visual_edit`, `Search`, `ApplyEdit`.
4. Local agent connect in the chat panel, auto-pick of the default path, subscription sign-in only if Anthropic approves.

## 10. Open questions for the founder

1. Ask Anthropic (sales form in their docs) to confirm hosted Claude Code with the user's own subscription login is allowed when the token lives in the user's sandbox? Until then: API key and connector only.
2. Primary button on desktop: "Use your API key" (my recommendation) or "Connect Claude.ai"?
3. Phase 1 writes bypass the host undo journal. Accept audit-log undo, or hold phase 1 for a host release?
4. Feega-paid model for users with no key, or never (the Terms bar reselling plan credentials; API credit we pay is separate)?
5. Which commands need confirmation vs block outright (package installs? network calls)?
6. Retention of audit rows and of redacted args (30 days, or forever)?
7. Free plan: allowed one connector in Claude ([docs](https://claude.com/docs/connectors/custom/add-unlisted)); does Feega gate sandbox tools by Cloud plan only?

## 11. Telemetry (add to `EVENTS` and the `usage_event_kinds` registry)

Server side: `mcp_connect_started`, `mcp_connect_done` (client, scopes), `mcp_tool_call` and `mcp_session` (exist; add tool, level, ms, result), `mcp_tool_blocked`, `mcp_tool_confirmed`, `agent_step_undone`, `agent_key_saved`, `agent_key_invalid`, `agent_first_edit` (ms from first chat view, path chosen, clicks).
Client: `agent_setup_shown`, `agent_setup_choice` (path), `agent_install_link_opened` (QR vs link), `agent_suggestion_used`. Stats: time to first AI edit p50/p90, share finishing under 60 s, drop-off per setup step, tool error rate, blocked-command rate, spend per agent session.

## Sources

- https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization
- https://claude.com/docs/connectors/building/authentication
- https://claude.com/docs/connectors/custom/add-unlisted
- https://claude.com/docs/connectors/building/directory-vs-custom (deep link format)
- https://www.anthropic.com/legal/consumer-terms
- https://code.claude.com/docs/en/legal-and-compliance
- https://docs.lovable.dev/introduction/getting-started, https://support.bolt.new/get-started/quickstart
