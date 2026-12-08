---
title: Invite client
description: One button in the editor sets a site up for Feega Studio and invites the client.
sidebar:
  order: 9
---

In the editor, open **Publish** in the top bar, right of **Share**, and choose **Invite client**. The **CMS** tab has the same button. Type the client's email and Feega does the rest.

## What it does

| Step | Result |
|---|---|
| Project | Reads the GitHub repository and the deploy branch from the project's git remote. |
| Site address | Finds it in your deploy config. It only asks when it cannot find one. |
| Code | Adds the Feega script to every page and the `frame-ancestors` header for your host. The edits appear in **Changes**. Ship them with your next deploy. |
| GitHub | Checks that the team GitHub is connected. An admin connects it from the dialog. A developer sends a request to the admins instead. |
| Studio site | Registers the site for your team. |
| View keys | Optional. Uploads the keys your data views use, read from your local `.env`, encrypted. Your client never sees them. |
| Invite | Sends the invite with the Content editor role. |

When it finishes, **Open in Studio** opens the site the way your client will see it.

## Where the site address comes from

Feega looks, in order, at `package.json` (`homepage`), the Astro `site` option, `netlify.toml`, `wrangler` routes, `vercel.json` aliases, the linked Vercel project, the Next config, and a `CNAME` file.

## What it writes

| Framework | Script goes in | Header goes in |
|---|---|---|
| Next.js | the app layout | `vercel.json`, `netlify.toml` or `next.config` |
| Astro | the layout | `vercel.json`, `netlify.toml` or `public/_headers` |
| SvelteKit | `src/app.html` | `vercel.json`, `netlify.toml`, `static/_headers` or `src/hooks.server.ts` |
| Plain HTML | every top-level page | `vercel.json`, `netlify.toml` or `_headers` |

If a header already sets another `frame-ancestors`, Feega leaves it alone and tells you the value to add.

## The Studios page

`oh.feega.app/app/studios` lists each studio with its public site, status, the people invited and three actions: **Open**, **Invite** and **Settings**. The status is **Ready** once the live site serves the script and allows Studio to frame it, and **Waiting for the snippet to go live** until then. Press **Check again** after you deploy. Branch, keys and manual registration live under **Settings**.

## The Publish menu

**Publish** in the top bar shows the live site address and whether the site is a Studio. It also holds:

| Item | When |
|---|---|
| **Publish changes** | Signed in, site is a Studio and drafts are pending. The count shows how many. With nothing pending it is off and says so. **Schedule** sits under it. |
| **Invite client** | Owners and admins. |
| **Open in Studio** | The site is a Studio and your role can use Studio. |
| **Sign in** | Signed out. Publishing needs an account. The editor works without one. |
