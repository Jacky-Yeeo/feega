---
title: CMS
description: Edit the pages of your project as a form with a live preview, edit in place, and send changes for review.
sidebar:
  order: 16
---

CMS mode is for the words and media of your pages. Switch to CMS in the top bar. Collections are on the left: Pages first, then the views of your data. Pick a page to edit it as a form in the middle. A live preview of that page sits on the right. Turn it off with the Preview button.

## Edit as a form

Each text, image, video and link of the page is an input, grouped by the sections of the page. Edit one and press Enter or click away: it is written to your source, like an edit in the preview. Text that comes from code is shown as Set by the developer and cannot be edited.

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

## Review before it goes live

The first edit by a client moves the project to a new branch, `feega/content-` plus the date. The base branch is never touched.

The client clicks Send for review and can add a note. Feega makes one commit with the changed fields. The agency reads the diff, then merges the branch. Your host redeploys as it always does.
