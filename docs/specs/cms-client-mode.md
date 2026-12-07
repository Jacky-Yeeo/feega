# Client content mode: a CMS that lives in the repo

Status: prototype on `feat/cms-client-mode`. Local only.

## Product

The agency marks what a client may edit. The client opens the live site, sees a plain panel with
only those fields, edits them on the page, and sends for review. Each change is written into the
source by the existing edit pipeline, on a branch. The agency reads the diff, merges, the host
redeploys. No external CMS, no database, no VPS.

## Decisions

### 1. Fields are declared in one file: `feega.content.json`

Not `data-feega-field` attributes. Reasons:

| | Manifest file | Attributes in markup |
|---|---|---|
| Markup stays clean, nothing ships to production | yes | no, ids reach public HTML |
| One reviewable place for label, group, type, limits | yes | no, metadata still needs a file |
| Claude or the agency can generate it in one diff | yes | edits across many files |
| Survives code moving around | no, positions drift | yes |

The cost is drift. Mitigation in v1: each field stores `tag` next to `at` (`file:line:col`, the
same coordinates the dev plugin stamps in the DOM). The host refuses a write when the tag at that
position changed and tells the client to ask the agency. v2: re-anchor by searching the file for
the tag with the last known value, and a "Refresh fields" command.

```json
{ "version": 1, "base": "main",
  "fields": [ { "id": "hero.title", "label": "Headline", "group": "Hero",
                "type": "text", "at": "index.html:20:11", "tag": "h1", "max": 60 } ] }
```

Rules: ids are lowercase `[a-z0-9._-]`; `at` is a relative path inside the project; no two fields
write the same thing on one element (a button may carry a text field and a link field).

### 2. Field types (one table, `field-types.ts`)

| Type | Input | Writes | Checked on the host |
|---|---|---|---|
| text | one line | element text | no `< > { }`, no line break, max 120 |
| paragraph | text area | element text | same, line breaks allowed, max 600 |
| price | one line | element text | text rules plus a digit, max 24 |
| link | url | `href` | https, mailto, tel, `/path`, `#anchor`; never `javascript:` or `//` |
| image | picker | `src` (drops `srcset`) | image file in the project or https; no `..` |

Per field `max` tightens the default. v2 types: list (add, remove, reorder items), rich text,
alt text, date, select, boolean (show/hide).

### 3. Client panel

Right column, 360px, over a full-width live page. Fields grouped by the agency's `group`, in the
agency's order. Text saves on Enter or blur and shows "Saved" or the reason it was refused. Image
fields show the current picture and a grid of project images; upload is a disabled placeholder.
Declared areas on the page have a dashed outline; hover fills it; clicking one focuses its field
and selects it. Clicking anything else shows "Your agency has not shared this part". Footer: change
list (was, now), an optional note, "Send for review". After sending: "Your agency will check it
before it goes live."

### 4. Roles: enforced on the host

A new visitor role `client` (`share-protocol`, beside `editor` and `viewer`). Two tables on the
host, both fail closed:

- Messages in (`share/gate.ts` calling `content/content-role.ts`): a client may send only
  `ready`, `content`, `content-set`, `content-submit`. Anything else is refused, including every
  raw edit, structure change, attribute or link write, upload, undo, routes, components and
  design reads. Unknown kinds are refused.
- Messages out (`share/view-filter.ts`): a client receives only the app address, status, phase,
  reload, and the content state. No file paths, layers, classes or logs.
- `content-set` is checked again in the host handler: the id must be declared and the value must
  pass the type rule. The UI hiding things is presentation only.

The agency marks fields with `content-make`, an editor-only message.

### 5. Approval flow

First client edit switches the working tree to `feega/content-YYYY-MM-DD` (created from the
current branch). Each edit goes through `fileEdits`, so undo and history work as in the editor.
"Send for review" stages only files named by the manifest and makes one commit signed by the
client ("Update site content: 3 fields", note and field list in the body). The base branch is
never touched. The agency sees the changed fields by label (was, now) in the editor and merges.
Production: push the branch, open a PR, the host builds a preview, merge redeploys.

Direct publish (per project, `"publish": "direct"`): not built. It would commit to `base`; to
be offered only for projects whose agency opts in, since it removes the approval.

### 6. How the client opens it

No install. Two ways, both reuse existing parts:

1. Share link with role `client`: the agency's editor session serves `/?content` through the
   existing relay. Needs the cloud API to accept `client` as a member role.
2. Feega Cloud: open the repo in a sandbox from GitHub, on `feega/content-…`, link opens
   `/?content`. Commit, push and PR use the GitHub connection already in Cloud.

### 7. What exists, what is new

Exists: edit pipeline (`literalText`, `attributeWrite`, `linkWrite`), `data-feega-src` stamping,
undo history, share gate and view filter, share relay, Cloud sandbox from GitHub, diff helpers.

New (built in this prototype): manifest parser and validator, field type table, `client` role and
its two tables, content host (state, set, submit, make), branch and commit flow, element reader,
Make editable, client panel (`ContentApp`), agency section, fixture `cms-site`.

New (not built): GitHub push and PR, cloud API role `client`, real share link minting for
clients, upload, list fields, re-anchoring, direct publish, notifications to the agency, i18n of
the panel, per-client field visibility.

## Risks

- Drift of `at` when the agency edits code. Refused loudly in v1; re-anchoring is the real fix.
- Dynamic content (loops, props, CMS data, i18n keys): the pipeline edits literals only. Those
  fields are refused with a reason; list fields and component props need their own writers.
- Clients cannot see unpublished pages or states (modals, logged-in views). Fields on them need
  a route in the manifest.
- Dev server needed: Cloud sandboxes cost money per client session. Idle shutdown and a
  read-only static preview mode matter before launch.
- Merge conflicts when the agency edits the same lines while a content branch is open.
- Trust: the client-role gate is the security boundary; `client` must never gain a message kind
  without a row in the table and a test.
- The view filter lists allowed kinds by name; a new `ToView` kind is hidden from clients by
  default, which is the intent.
