---
title: Invite client
description: One button in the editor sets a site up for Feega Studio and invites the client.
sidebar:
  order: 9
---

In the editor, open **Client Handoff** in the top bar, right of **Share**, and choose **Set up and invite client**. The **CMS** tab has the same button. Type the client's email and Feega does the rest.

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

## The Client Handoff menu

**Client Handoff** in the top bar, right of **Share**, shows the live site address and the state of the client version:

| State | Meaning |
|---|---|
| Not set up | The site is not registered as a Studio yet. **Set up and invite client** runs the steps above. |
| Waiting for the snippet | The site is registered but the Feega script is not in your code yet. Ship the edits listed in **Changes**, or run **Finish setup** again. |
| Ready | The site is registered and the script is in place. **Invite client** sends another invite. |

**Open in Studio** shows once the site is registered. Setup and invites are for owners and admins. Signed out, the menu asks you to sign in. The editor works without an account.
