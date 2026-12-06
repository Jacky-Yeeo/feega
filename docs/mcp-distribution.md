# MCP and skill distribution checklist

Researched 2026-12-06 from each channel's own docs. Nothing here is submitted. The founder submits.

## What is distributed

| | Value |
|---|---|
| Remote MCP | `https://oh.feega.app/mcp`, Streamable HTTP, OAuth with dynamic client registration |
| Local MCP | `npx -y feega mcp` (stdio), npm package `feega` |
| Registry name | `io.github.andreabuttarelli/feega` |
| Repo | https://github.com/andreabuttarelli/feega (public) |
| Logo | `plugins/feega/.claude-plugin/icon.png` (512x512 PNG). Cline wants 400x400: `sips -z 400 400 plugins/feega/.claude-plugin/icon.png --out /tmp/feega-400.png` |
| Contact | support@feega.app |
| Skill | `skills/feega`, `plugins/feega` |

One-liner (under 100 characters, used by the registry):

```
Design your running web app and let agents read and edit its source. Feega projects over MCP.
```

Long description:

```
Feega is a visual editor that works inside your codebase. Select an element in your running app, edit it, and the change lands in the source as a Tailwind class or a CSS rule. The MCP server lets an agent list your Feega projects, read and commit files in their GitHub repos, and see the element you selected in an open session. OAuth sign-in. Local stdio mode: npx -y feega mcp.
```

Tools of the remote server are listed in `docs/claude-directory-submission.md`.

## Channel summary

| Channel | Alive | Submit | Account | Reviewed | Priority |
|---|---|---|---|---|---|
| Official MCP Registry | yes | CLI `mcp-publisher` | GitHub login | no (automatic checks) | 1 |
| GitHub MCP Registry | yes | auto, fed by the official registry | no | no | 1 (free after 1) |
| PulseMCP | yes, submissions paused | auto-ingests the official registry | no | n/a | 1 (free after 1) |
| Smithery | yes | web form or CLI | yes | scan only | 2 |
| Glama | yes | auto-indexes GitHub, claim with `glama.json` | yes (to claim) | no | 2 |
| punkpeye/awesome-mcp-servers | yes | PR | GitHub | yes (maintainers, needs Glama backlink) | 2 |
| punkpeye/awesome-remote-mcp-servers | yes | PR | GitHub | yes | 2 |
| Docker MCP Catalog | yes | PR to docker/mcp-registry | GitHub | yes (Docker team) | 3 |
| Cline MCP marketplace | yes | GitHub issue | GitHub | yes (a couple of days) | 3 |
| mcp.so | yes | form at mcp.so/submit | not stated | yes | 3 |
| mcpservers.org | yes | form, free (2 weeks) or paid $39 (24 h) | no | yes | 3 (free plan) |
| cursor.directory | yes | not verified, page rate-limited the fetch | likely | unknown | 3 |
| VS Code MCP gallery | yes | none, reads the GitHub MCP Registry | no | no | free after 1 |
| LobeHub | yes | "Submit MCP" button on lobehub.com/mcp, or Publish prompt for an agent | likely | unknown | 4 |
| skills.sh / `npx skills` | yes | none, listed after installs | no | automated audit | 1 |
| Anthropic directory (connector, plugin) | yes | portal claude.ai/directory/manage | paid Claude plan | yes | 1, see `docs/claude-directory-submission.md` |
| Awesome skill lists | yes | PR | GitHub | yes | 3 |
| Codex and Antigravity marketplaces | owned by `feat/agent-plugins` | see `docs/plugin-submissions.md` on that branch | | | n/a |

## 1. Official MCP Registry

Do this first. GitHub MCP Registry, the VS Code gallery and PulseMCP read from it.

Needs the npm package to carry `mcpName` (already in `npx/package.json`, ships with the next npm release). The registry checks the published package.

1. Release `feega` to npm. Check: `npm view feega mcpName` prints `io.github.andreabuttarelli/feega`.
2. Set `version` and `packages[0].version` in `server.json` to that release. A test keeps them equal. The committed `0.6.2` is a placeholder: npm latest was 0.6.1 when this was written.
3. Install the CLI: `brew install mcp-publisher`.
4. From the repo root:

```bash
mcp-publisher login github
mcp-publisher publish
```

The login prints a device URL and a code. Sign in as the GitHub user `andreabuttarelli`: the `io.github.andreabuttarelli/` prefix is only allowed for that account.

5. Check: `curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.andreabuttarelli/feega"`.

Each new npm release needs `server.json` bumped and `mcp-publisher publish` again. The registry also documents a GitHub Actions workflow for that.

Schema: `https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json`, vendored in `scripts/mcp-registry/server.schema.json` and checked by `scripts/mcp-registry/mcp-distribution.test.ts`. To update, replace the vendored file and the `$schema` URL.

## 2. GitHub MCP Registry and VS Code gallery

No submission. GitHub's registry is fed by the official registry; VS Code reads GitHub's. Publishing in step 1 is enough. Check github.com/mcp a day later.

## 3. PulseMCP

pulsemcp.com/submit says submissions are paused and that it picks up official-registry servers automatically. Nothing to do after step 1.

## 4. Smithery

Account needed. No file in the repo is required for an external URL server (`smithery.yaml` is for servers Smithery builds or hosts).

- Web: https://smithery.ai/new, enter `https://oh.feega.app/mcp`, finish the flow.
- CLI: `smithery mcp publish "https://oh.feega.app/mcp" -n @andreabuttarelli/feega` (flags per Smithery's publish page, check `smithery mcp publish --help`).

Smithery scans the URL. Feega answers 401 without a token, so the scan may fail. Smithery's fix: allow the `SmitheryBot/1.0` user agent, or serve a static server card at `/.well-known/mcp/server-card.json`. Not added: the card format was not verified. If the scan fails, tell the agent and it adds the card to the web app.

## 5. Glama

Glama auto-indexes public GitHub repos. To own the listing, `glama.json` is at the repo root with `maintainers: ["andreabuttarelli"]`. Then sign in at glama.ai with GitHub and run the claim flow on the server page. Needed before the awesome-mcp-servers PR: it requires a backlink to the Glama listing.

## 6. awesome-mcp-servers

Repo: https://github.com/punkpeye/awesome-mcp-servers. PR, reviewed. Rules from CONTRIBUTING.md: the PR must link the Glama listing (add a badge or link to the README and mention it in the PR); one server per line; alphabetical inside the category; public GitHub repo.

Add under `🛠️ Developer Tools`, alphabetical:

```
- [andreabuttarelli/feega](https://github.com/andreabuttarelli/feega) 📇 🏠 🍎 🪟 🐧 - Design a running web app in the browser and write the edits to source. Lists projects, reads and edits repo files, and reports the selected element.
```

Legend: 📇 TypeScript, 🏠 local, 🍎 🪟 🐧 OS. If maintainers want the remote entry too, use https://github.com/punkpeye/awesome-remote-mcp-servers below.

## 7. awesome-remote-mcp-servers

Repo: https://github.com/punkpeye/awesome-remote-mcp-servers. The endpoint must answer an MCP `initialize`; ours does after auth, check the contributing text. Add under `Developer Tools`:

```
- [Feega](https://www.feega.app) `https://oh.feega.app/mcp`
  🔐 - Design a running web app in the browser. Lists projects, reads and edits repo files, reports the selected element.
```

`🔐` means OAuth.

## 8. Docker MCP Catalog

Repo: https://github.com/docker/mcp-registry. Remote servers are accepted, with no Dockerfile. Needs a public endpoint, transport `streamable-http`, a docs URL and OAuth details. The Docker team reviews and asks for test credentials through a form; use the test account, never put credentials in the PR.

1. Fork and clone.
2. `task remote-wizard` creates `servers/feega/server.yaml`, `tools.json` and `readme.md`.
3. Give: name `feega`, type remote, transport `streamable-http`, URL `https://oh.feega.app/mcp`, docs `https://docs.feega.app/more/use-feega-from-claude/`, OAuth yes.
4. Test with `task catalog` and `docker mcp catalog import`, then open the PR.

## 9. Cline MCP marketplace

Repo: https://github.com/cline/mcp-marketplace. Open an issue with the MCP server submission template:

- GitHub repo URL: `https://github.com/andreabuttarelli/feega`
- Logo: 400x400 PNG (see the resize command above)
- Reason: `Feega edits the source of a running web app from the browser. The MCP server lists projects, reads and edits repo files, and reports the selected element. Install: npx -y feega mcp, or the remote https://oh.feega.app/mcp with OAuth.`

Before submitting, give Cline only the README and check it can set the server up from the MCP section. An optional `llms-install.md` in the repo helps. Reviewed on adoption, credibility, maturity and security.

## 10. mcp.so

Form at https://mcp.so/submit: paste `https://github.com/andreabuttarelli/feega`, check name, description, config and tools, submit. Listing goes live after review. Whether it needs sign-in was not stated.

## 11. mcpservers.org

Form at https://mcpservers.org/submit. Fields: Server Name `Feega`, Category `Development`, Short Description (one-liner above), Link `https://github.com/andreabuttarelli/feega`, Official MCP Registry Name `io.github.andreabuttarelli/feega` (after step 1), Remote connections yes, Contact `support@feega.app`, plan Free (reviewed in 2 weeks).

## 12. cursor.directory

https://cursor.directory/mcp. The fetch was rate-limited (HTTP 429), so the flow is unverified. Open the page, find the submit action, and use the one-liner, the repo URL and the Cursor link from the README. The install link is generated by `scripts/mcp-registry/install-links.ts`.

## 13. LobeHub

https://lobehub.com/mcp has a "Submit MCP" button for requesting a listing, and a Publish prompt that hands the work to an agent. No written review criteria found. Use the repo URL and the one-liner.

## 14. Skill: skills.sh and `npx skills`

There is no submission. skills.sh ranks skills from anonymous install telemetry of the skills CLI, and a skill appears after someone runs the install.

Command, checked against the vercel-labs/skills README (`npx skills add <owner/repo>`):

```bash
npx skills add andreabuttarelli/feega
npx skills add andreabuttarelli/feega --skill feega
```

Run it once yourself from a clean directory so the skill is indexed, and confirm the install does not skip `skills/feega/SKILL.md`. A malformed SKILL.md can be silently skipped. skills.sh runs an automated audit on first install.

## 15. Skill: Anthropic directories

Portal https://claude.ai/directory/manage, plugin bundle and connector are separate submissions. Full steps and listing text are in `docs/claude-directory-submission.md`. Plugin source: repo `andreabuttarelli/feega`, path `plugins/feega`, branch `main`. Anthropic's docs conflict on the plan needed (any paid plan, or Team/Enterprise with directory access): try with the paid account.

## 16. Awesome skill lists

All PR-based, reviewed, rules not verified. Read each CONTRIBUTING or README first.

- https://github.com/travisvn/awesome-claude-skills
- https://github.com/ComposioHQ/awesome-claude-skills
- https://github.com/VoltAgent/awesome-agent-skills

Entry text:

```
- [Feega](https://github.com/andreabuttarelli/feega/tree/main/skills/feega) - Set up a web project for Feega visual editing, start the editor, and write markup Feega can edit back into source. Install: `npx skills add andreabuttarelli/feega`.
```

## 17. Codex and Antigravity

Handled on `feat/agent-plugins` (`.codex-plugin`, `.antigravity-plugin`, `docs/plugin-submissions.md`). Not repeated here.

## Install links in the README

The README "MCP server" section links are generated by `scripts/mcp-registry/install-links.ts` and a test fails if they drift.

| Client | Source | Verified |
|---|---|---|
| Cursor | cursor docs: `cursor://anysphere.cursor-deeplink/mcp/install?name&config=base64` | format from docs; the docs show a stdio example only, remote `{url}` follows mcp.json |
| VS Code | `vscode:mcp/install?<urlencoded JSON>` | third-party sources only; VS Code docs do not document it. `code --add-mcp` is documented |
| Goose | `goose://extension?url=...&type=streamable_http` and `cmd=npx&arg=...` | goose docs |
| Codex | `codex mcp add NAME --url URL`, `codex mcp login NAME` | Codex docs |
| Zed | `context_servers` with `url` | Zed docs |
| Warp | `{ "Name": { "url": ... } }` | Warp docs. No add-server deeplink exists |
| Windsurf | `mcpServers` with `serverUrl` | secondary sources; Windsurf docs moved to docs.devin.ai and the snippet page was not reachable |
| Claude | `claude mcp add --transport http`; claude.ai custom connector | not re-fetched here |

Click each link once on a machine with the client before announcing.
