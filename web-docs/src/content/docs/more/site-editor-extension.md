---
title: Feega Studio and the Chrome extension
description: Let content editors edit the text of a live site and send it to GitHub. Studio runs in the browser at oh.feega.app, the Chrome extension runs on the site itself. In development.
sidebar:
  order: 8
---

Feega Studio lets a content editor change the copy of a site that is already live. The site stays in its repository: an edit becomes one commit, and your host redeploys the way it always does. Nothing is built or run for you. Studio and the Chrome extension show the same panel, so a content editor sees one product either way.

## Set it up

1. An admin opens **Studios** at `oh.feega.app/app/studios` and clicks **Connect GitHub**. The connection belongs to the team: content editors never connect GitHub, and commits are made with it. See [Team GitHub](/more/team-github/).
2. Register the site: its address, the repository (`owner/name`) and the branch.
3. Add the script to every page of the site, once: `<script src="https://oh.feega.app/feega-site.js" defer></script>`. The Studios page shows it with a **Copy** button. The script does nothing unless Studio frames the page.
4. Let Studio frame the site by sending the header `Content-Security-Policy: frame-ancestors https://oh.feega.app`.
5. Invite the client from **Team** with the **Content editor** role. They sign in and only see Studio, on the sites you registered.

## Edit, drafts and Publish

Open `oh.feega.app/studio`, choose the site, then a page. Click an outlined text on the page, or pick its field in the panel, and type. The page updates as you type.

Press Enter or leave the field and the change is saved as a **draft** on the team, per site, page and field. A draft is never published. Everyone on the team who has the site open sees it within a couple of seconds, with who edited it and when, in Studio and in the extension. You can edit a field again as many times as you like. Putting the original text back removes the draft.

The top bar **Publish** menu and the **CMS** tab's **Publish** button do the same: **Publish** commits all drafts in one commit through the team's GitHub connection, then clears them for everyone. The commit carries a `Feega-Editor` trailer with the name and email of the person who published, and an `Edited-with` trailer that names where the edit came from: `Feega Studio`, `Feega Chrome extension` or `Feega editor`. Text and link changes are committed directly. Other kinds of change (images, colours) are marked as waiting for approval and are not committed. An owner, admin or developer sees them under **Waiting for approval** and chooses **Approve and publish**, which commits them, or **Reject**, which sends them back to draft. If the branch moved since the site was deployed, nothing is written and the drafts stay.

After a publish the live site still shows the old text until it redeploys. Until then the field says **Published, waiting for the site to update**, not "Set by the developer".

Without the script the panel still lists the page's texts from the repository and says the live page is not connected, so the form still works.

## Drafts from the Feega editor

In the Feega editor (VS Code extension, `npx feega` or the desktop app), a project whose GitHub `origin` remote is a site your team registered, with you signed in, uses the same drafts. See [CMS](/editing/content/#team-sites-and-drafts). Drafts you save there appear in Studio and the extension, and the other way round.

## Schedule a publish

Next to **Publish**, **Schedule** takes the current drafts as a snapshot and publishes them at the time you pick. Times are shown in your local time and in UTC. The list under the buttons shows each scheduled publish with **Reschedule** and **Cancel**. At the time, Feega runs the same publish as the button. If it is refused, for example because the branch moved, the schedule is marked failed and the panel shows the reason; you can reschedule it. Edits made after you scheduled stay drafts.

## Data views and keys

A site can declare data views in `.feega/views/*.json` (see [Data views](/editing/data-views/)). In Studio and the extension each view is run on the Feega server: it reads the view from the repository with the team's GitHub connection, takes the keys it needs from Feega, and returns only the rows. The browser never receives a key, a key name or the source address.

A view with `"audience": "client"` is shown to content editors. A view without it is for the team only, and a content editor cannot read it. Views are read-only in Studio.

The keys a view uses are environment variable names such as `SUPABASE_ANON_KEY`. An owner, admin or developer publishes them once: on **Studios**, open **Data view keys** for the site. Feega lists exactly the names the views use. Paste the matching lines of your local `.env` and choose **Upload to Feega (encrypted)**. Keys are published to Feega, stored encrypted, and readable by your team only. Content editors never see them. If a key is missing, a content editor sees "Ask your developer to publish this view's keys". Views that read a folder are not available in Studio yet.

## The Chrome extension

The extension loads the same script into the page you open and shows Studio's panel in Chrome's side panel. Click the extension icon on a registered site, sign in, and edit. Build it with `node site-extension/build.mjs`, then in `chrome://extensions` turn on Developer mode and choose **Load unpacked** on `site-extension/dist`. It is not in the Chrome Web Store yet.

## What can be edited

Feega reads the text files of the repository and matches each text on the page to its literal in the code, including Markdown and front matter, JSON and YAML data files.

- **Solid outline:** the text appears once in the code.
- **Dotted outline:** the same text appears in several places, for example a header and a footer. Editing it changes every place.
- **Grey outline:** locked, for example because the text comes from a database. Dynamic text stays locked.

Before it commits, Feega reads the branch again. If a text changed in the repository since the site was deployed, or now appears in a different number of places, nothing is written. Special characters are escaped for each file type.

## Roles and access

- **Admin** connects GitHub, registers sites and invites people.
- **Developer** works in the editor and Cloud, and can **Preview as editor** from the Studios page.
- **Content editor** can only use Studio and the extension, on the registered sites, and read client views. Content editors are free and do not use a seat.
- **Viewer** cannot edit.

See [Team roles](/more/team-roles/).

The extension never holds a GitHub token. It signs in to `oh.feega.app`, and every request names the site and is checked against the team's registered sites.

## Limits

Drafts update by polling every two seconds, not by push. A schedule left running when the server stopped is run again after 15 minutes. Scheduled publish needs a cron running every minute on the server.
