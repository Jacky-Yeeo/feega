---
title: Use Feega from Claude (remote MCP)
description: Add Feega as a custom connector in the Claude apps, on desktop or phone, to list your projects, read files and edit them live in the editor you have open.
sidebar:
  order: 10
---

Feega runs a remote MCP server at `https://oh.feega.app/mcp`. Add it to Claude as a custom connector and Claude, including the mobile app, can work on your Feega projects without your computer being on.

This is separate from [`npx feega mcp`](/more/connect-your-agent-via-mcp/), which runs on your machine and reads the element you selected. Both keep working.

## Add the connector

The fastest way is the button. In Feega Cloud at [oh.feega.app/app](https://oh.feega.app/app), choose **Add to Claude.ai** under Use Feega from Claude. It opens this link in a new tab:

```
https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp
```

Confirm the connector in Claude. Feega asks you to sign in if you are not, then press allow. You sign in through OAuth, so there is no token to copy or paste.

To do it by hand:

1. Open Claude, then Settings, then Connectors.
2. Choose Add custom connector.
3. Name it Feega and enter `https://oh.feega.app/mcp`.
4. Claude opens Feega. Sign in if you are not, then press allow.

The connector is now available in every Claude app you are signed in to, including the phone.

## Add it to Claude Code

Pick one.

One command:

```bash
claude mcp add --transport http feega https://oh.feega.app/mcp
```

The plugin, which adds the same connector and the Feega skill. Run these in Claude Code:

```
/plugin marketplace add andreabuttarelli/feega
/plugin install feega@feega
```

The first time Claude Code uses Feega, it opens the browser for you to sign in.

## Ask any agent to set it up

Paste this into your agent:

```
set up feega — https://www.feega.app/llms.txt
```

The page tells the agent which of the steps above fits the client it runs, including a config for other MCP clients. It contains no token. You sign in in the browser the first time.

You find the same buttons and copy fields in Feega Cloud at `oh.feega.app/app`, and in the editor under the Feega menu, **Connect your agent**.

## What Claude can do

| Tool | What it does | Kind |
|---|---|---|
| `list_projects` | Lists the projects of your teams, with repo, branch and last edit | Read only |
| `project_activity` | Shows who is working on a project now, and who edited it last | Read only |
| `open_project` | Returns the link that opens a project in Feega Cloud, and the Live link when a session is already open | Read only |
| `read_file` | Reads a file from the open session's working copy. With no session open, from the project's GitHub repo, on its branch | Read only |
| `edit_file` | Writes a file in the open session, live. With no session open, commits to the project's branch with the message `Edit via Feega MCP: <summary>` | Writes |
| `selection` | The element selected in an open session of the project: source file and line, element and styles | Read only |
| `changes` | The edits made in an open session, the same rows as the Changes tab | Read only |
| `screenshot` | A screenshot of the preview of an open session | Read only |

## Claude as an agent in Feega Cloud

For a project that runs in Feega Cloud, Claude drives the project's sandbox itself. These tools wake the sandbox and work through the same editor you have open, so every edit lands in its undo history.

| Tool | What it does | Kind |
|---|---|---|
| `feega_projects` | Lists your projects | Read only |
| `feega_open` | Wakes the project's sandbox and waits for it, up to 90 seconds. Claude calls it first | Starts the sandbox |
| `feega_list_files`, `feega_search`, `feega_read_file` | Lists, searches and reads the files as they are in the editor now | Read only |
| `feega_edit_file` | Edits a file through the editor, with a one-line summary, and returns the step to undo | Writes |
| `feega_context` | Where you are: the page, the preview width and the selected element of each open editor, plus the routes of the app. Claude calls it right after `feega_open` | Read only |
| `feega_routes` | The pages of the app with their params and example slugs | Read only |
| `feega_screenshot` | A screenshot of any page, mobile or desktop, rendered in the sandbox with a headless browser. No editor needs to be open | Read only |
| `feega_undo` | Reverts one of its edits through the editor's undo history | Writes |
| `feega_say` | Shows a message to you in the editor: a note at the start, a question, a summary at the end | Message |

Open the project in Feega Cloud and look at the Agent tab. It shows **Claude is connected**, each step as it happens, and Claude's messages. Undo on a step reverts it. If you changed the file since, the step says it changed and nothing of yours is overwritten. **Pause agent** refuses everything Claude asks until you resume.

If you edit a file after Claude read it, Claude's edit to that file is refused and it reads the file again: your change wins.

`feega_open` also starts a project that never ran in Feega Cloud. It needs your GitHub connected in Feega and read access to the repo, and says so when it does not have them.

Feega charges nothing for the AI. Claude uses your own Claude plan. The sandbox hours follow your Feega plan.

## Examples

- "List my Feega projects." Claude calls `list_projects`.
- "Who is working on Landing right now?" Claude calls `project_activity`.
- "Read `src/lib/Hero.svelte` in Landing and make the heading larger." Claude reads the file, then writes the change in the open session, or commits it when none is open.
- "What element do I have selected in Landing?" Claude calls `selection` and answers with the file and line.
- "Show me the preview of Landing." Claude calls `screenshot`.

`edit_file` is the only tool that writes. Claude marks it as a change and asks you before it runs.

## Open sessions

`selection`, `changes` and `screenshot` ask an editor that has the project open right now. There are two kinds, and Feega asks the one that was active most recently:

| Where the project is open | What you do |
|---|---|
| Feega on your computer, with a Live link | Press Share and start a Live link, which needs a Feega Cloud seat. Claude asks your editor through the link. |
| Feega Cloud in a browser tab | Open the project at `oh.feega.app/app`. Claude asks the open tab. |

If neither is open, Claude is told to open Feega locally with a Live link, or to open the project in the browser. If the one asked does not answer, Feega tries the other.

Only members of the project's team can ask, and only through a short-lived request Feega signs for that question. Answers never include paths on your computer, and a screenshot is capped in size. An editor that does not answer within 20 seconds is reported as not answering.

## Edit live from your phone

When the project is open in Feega, `edit_file` writes the file in that session instead of committing. Your dev server reloads, and the edit shows in the Changes list like any other, so Save, Open PR and revert work as usual. `read_file` reads the same working copy, so Claude sees edits you have not saved. Claude is told where the edit landed: the open session on your computer, or the Feega Cloud tab.

If the session is open but does not answer, Claude gets the error and nothing is committed to GitHub. Only when no session is open does `edit_file` commit to the branch, and it says so.

When Claude writes in your session, Feega shows "Claude (remote) changed <file>" in the editor with an Undo button. The edit also stays in the Changes list, where you can revert it.

Claude can only write in a session that belongs to the project, and Feega checks that itself instead of trusting what your computer reports. Three things must hold when the Live link starts:

- The session reports the same GitHub repo as the Feega project. A project with no repo only takes a session from the member who created it. If the repo differs, starting the Live link fails with a message saying so.
- Your Feega account is connected to GitHub (account settings, GitHub).
- GitHub tells Feega, through that connection, that you can push to the project's repo. Feega keeps the answer for 10 minutes.

If your account is not connected, GitHub says you cannot push, or GitHub does not answer, the Live link still starts and your team can still use it, but Claude does not use that session: its edits go to GitHub until you connect GitHub and start the Live link again. The same happens with a session from an older Feega that does not report its repo.

Claude cannot write outside the project folder, and the rules in [Protected files](#protected-files) apply to your computer too. They are checked again there, so a symlink that points at `.env` is refused as well.

To start a session from the phone, ask Claude to open the project. `open_project` returns the Feega Cloud link. Open it on the device where you want to watch: the Cloud editor starts in that browser, so Claude cannot start it for you, and it waits for you. Feega Cloud follows your plan: if your team needs a paid plan, Claude is told why instead of getting a link. Until a session is open, Claude's edits go to GitHub.

## Access

Claude acts as you. It only sees projects of teams you belong to, and it can only touch a repo the Feega GitHub App is installed on. If it is not, `read_file` and `edit_file` say so and link to the install page.

With no session open, `edit_file` commits straight to the project's branch. A protected branch refuses the commit.

It needs the developer role or higher in the project's team, for a commit and for a write into an open session. Viewers and content editors cannot use it. The commit goes through the team's GitHub connection.

## Protected files

The same rules apply to GitHub and to an open session, whatever the case of the name.

- Never read or written: `.env` files, `.envrc`, `.dev.vars`, `.git/`, `.aws/`, `.ssh/`, `.npmrc`, key files such as `*.pem` and `id_rsa`, and service account files.
- Never written, but readable: files that run code or hold settings, such as `package.json`, lockfiles, `.github/`, `.vscode/`, `.husky/`, `.devcontainer/` and CI config.
- Refused: paths with `..`, a `:`, or a name ending in a dot or a space.

Change those files yourself.

## Data and support

Feega keeps your sign-in tokens, as hashes, and nothing else about your requests. File contents, edits, selections and screenshots pass through to answer Claude and are not stored. See the [privacy policy](https://www.feega.app/privacy). Questions: support@feega.app.

## Disconnect

Open [oh.feega.app/app/settings/profile](https://oh.feega.app/app/settings/profile), find **Connected apps** and press **Revoke** next to Claude. Claude loses access at once. The Disconnect button in the editor's Agent tab opens the same page. You can also remove the connector in Claude, under Settings, then Connectors.
