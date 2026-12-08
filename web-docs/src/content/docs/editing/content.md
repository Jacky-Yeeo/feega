---
title: CMS
description: Edit the pages of your project as a form with a live preview, edit in place, and publish changes.
sidebar:
  order: 16
---

CMS mode is for the words and media of your pages. Switch to CMS in the top bar. Collections are on the left: Pages first, then the views of your data. Pick a page to edit it as a form in the middle. A live preview of that page sits on the right. Turn it off with the Preview button.

## Edit as a form

Each text, image, video and link of the page is an input, grouped by the sections of the page. Edit one and press Enter or click away: it is written to your source, like an edit in the preview. Text that comes from code is shown as Set by the developer and cannot be edited.

## Team sites and drafts

When the project's GitHub `origin` remote is a site your team registered in Feega, and you are signed in, CMS mode works like Studio. The panel says that drafts are shared with your team.

- Press Enter or click away: the change is saved as a draft on the team. Your files and git are not touched, and nothing goes live.
- Drafts that teammates save in Studio, the Chrome extension or another editor show up here within a few seconds, with who made them. Yours show up there.
- **Publish** sends all the team's drafts through Feega, which commits with the team's GitHub connection. **Schedule** does the same at the time you pick. Pull the branch to get the commit in your project.
- The commit says `Edited-with: Feega editor`.

The site is found from the remote and the branch you are on. If the team registered several sites for the repository, the one on your branch wins. Links and images are not team drafts yet: change them in the code.

Without a registered site, or when signed out, edits are written to your source as described below. Nothing is published until you press **Publish**.

## Live preview while you type

What you type in the form shows in the preview on every keystroke, before anything is written. A picture you choose or upload shows at once. Press Enter or click away to write it to your source. Press Escape to drop the change and restore the preview.

## Edit text

In the preview, click a text and type. The change is written to the markup in your source when you press Enter or click away. A field shows Saved, or the reason it was refused.

Each kind of text has limits. A headline is one line. A paragraph can have line breaks. A price needs a digit. A link must be https, mailto, tel, a path or an anchor.

## Edit images and video

In the form, pick Replace on an image and choose a file from your project, or use Upload, or drop a file on it. The source is updated and the old size hints are dropped.

## Add blocks

Hover a block to see the + handle. Click it, or type `/` on an empty line, to pick what to add.

## What you cannot edit

Feega writes text that lives in your markup. These are refused with a reason:

- Text from code, such as a prop, a constant, a loop or a translation key.
- Text on a page you cannot reach, such as a modal or a logged-in view.
- Anything the agency did not share, when you are a client.

Change those where they are defined, in design mode or in your code.

## Client role

CMS can be given to a client. The client opens a link and sees only CMS: Pages and the views the agency allows with `"audience": "client"`. There is no mode switch and no developer controls.

The agency chooses what the client can edit in `feega.content.json` at the root of the project. Each field has an id, a label, a group, a type, a place in the source and an optional length limit.

```json
{
  "version": 1,
  "base": "main",
  "fields": [
    {
      "id": "hero.title",
      "label": "Headline",
      "group": "Hero",
      "type": "text",
      "at": "index.html:20:11",
      "tag": "h1",
      "max": 60
    }
  ]
}
```

Types are `text`, `paragraph`, `price`, `link` and `image`. To add a field, right-click an element and choose Add to CMS. Feega writes the entry for you.

The client role is enforced by the editor, not by the panel. A client cannot send any other edit, even by hand. If the code at a field moved, the edit is refused and the client is told to ask the agency.

## Publish policy

The agency decides what a client can publish without approval. In CMS mode, open Changes and Publishing rules. Each kind of change is either Goes live or Needs approval:

| Kind | Default |
|---|---|
| Text | Goes live |
| Links | Goes live |
| Images | Needs approval |
| Data | Needs approval |
| New sections | Needs approval |

The choice is saved in `feega.content.json`, so it is reviewed and versioned with the code:

```json
{ "version": 1, "base": "main",
  "publish": { "deploy": "main", "policy": { "image": "auto" } },
  "fields": [] }
```

`policy` lists only the kinds that differ from the defaults. `auto` goes live, `approval` waits. `deploy` is the branch that goes live. It defaults to `base`. The editor enforces the policy, a client cannot change it. A data change that needs approval is refused for a client: ask the agency to make it, or set Data to Goes live for that project.

## What happens when a client sends

When a client clicks Publish in a project that is not a team site, Feega splits the changes by the policy:

- Changes that go live become one small commit on the deploy branch, with a message such as `Content: changed headline on Hero`. It is pushed to the remote. If the push is refused, nothing is lost: those changes wait for approval instead.
- The rest go to a branch, `feega/content-` plus the date. The deploy branch is not touched.

The Changes list shows each change as Published, Waiting for approval or Reverted. A published change shows Live. If the project has a `vercel.json`, `netlify.toml` or `wrangler.toml`, it also says your site updates in a minute or two. Feega does not call your host.

## Page status and history

Each page in the collections list has a dot. Yellow means the page has changes that are not live yet: unsent edits or changes waiting for approval. Green means every change is live. No dot means nobody changed it. A reverted change leaves no dot.

In the form, a field that changed shows who changed it and when. In Changes, History lists every field change on the page: author, before and after, and its stage (Draft, Waiting for approval, Published or Reverted). The author is a person from the share, or an agent. Edits made straight in the code are listed as Edited in code.

## Undo a publish

Every published change has Undo publish. It adds a revert commit on the deploy branch and pushes it. Nothing is reset or force-pushed. If a later change touched the same text, the undo stops and says so.

## Approve or reject

The agency sees each waiting change with what was and what is now. Approve merges it into the deploy branch and pushes it. Reject sets the branch aside as `feega/rejected-` plus the date, and the site stays as it is. An approved change can be undone like any other.
