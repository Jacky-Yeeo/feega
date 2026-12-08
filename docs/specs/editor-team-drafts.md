# Editor content mode follows the Studio model

Status: implemented on `feat/studio-followups`.

## Rule

Content mode in the Feega editor (VS Code extension, `npx feega`, desktop) is Studio on a local
project. A field edit is a draft. A draft is never a commit. Publishing is one explicit action.

## Which site is this project

A project is a registered site when all of these hold:

1. the user is signed in to Feega;
2. `git remote get-url origin` is a GitHub repository, normalised to `owner/name`;
3. the user's team registered a site for that repository (`GET /api/v1/site-edit/sites/match`).

The server compares `owner/name` case-insensitively, only among sites of teams where the user's
role may use Studio. When several sites share the repository, the one registered on the current
branch wins, otherwise the first. A feature branch therefore still maps to its site. The answer
is `{ origin, slug, orgId }` or `null`. Repository and branch of other teams never leave the server.

The answer is cached for a minute per project folder.

## Registered site and signed in: team mode

| Action | What happens |
|---|---|
| Enter or blur in a field | `PUT /site-edit/drafts` with `route`, `original`, `text`. The working tree and git are not touched. |
| Panel state | Fields show the team draft when one exists. "Changed" lists the team drafts with who and when. Refreshed every few seconds, so Studio drafts show up here and editor drafts show up in Studio. |
| Publish | `POST /site-edit/publish` with `surface: "editor"`. The server commits through the team GitHub connection. Image and colour changes wait for approval, as in Studio. |
| Schedule | `POST /site-edit/schedules` with `surface: "editor"`. The same runner publishes it. |

`route` is the page route of the field's source file (`routeOfPath` in `@feega/site-text`).
`original` is the field's current text in the source, the same key Studio uses.

## Not registered, or signed out: local mode

The previous behaviour stays: edits write the working tree on a content branch. Nothing is
published by Enter or blur. The button says "Publish". It commits the branch locally, as before.

## Panel

The panel polls the host every four seconds in team mode, so teammates' drafts appear without a
reload. Publish and Schedule are explicit buttons. Enter and blur only save the draft. Both the
client panel and the agency form use the same host messages: `content-set` for manifest fields,
`content-draft` for any text on a page, `content-submit` to publish, `content-schedule` to schedule.

## Commits

The trailer names the surface: `Edited-with: Feega editor`. Studio and the Chrome extension send
their own surface. One table, `Surface`, in `@feega/site-text`.
