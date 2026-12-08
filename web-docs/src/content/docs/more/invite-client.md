---
title: Invite client
description: One button in the editor sets a site up for Feega Studio and invites the client.
sidebar:
  order: 9
---

In the editor, open **Handoff** in the top bar, right of **Share**, and fill **Live site address** (prefilled when Feega finds it, otherwise paste the public URL). **Client emails** is optional: type none, one or several, separated by commas, spaces, semicolons or new lines. Press **Set up Studio** (no emails), **Hand off to client** (one) or **Hand off to N clients** and Feega does the rest. The **CMS** tab has an **Invite client** button too.

## What it does

| Step | Result |
|---|---|
| Project | Reads the GitHub repository and the deploy branch from the project's git remote. |
| Site address | Finds it in your deploy config. It only asks when it cannot find one. |
| Code | Adds the Feega script to every page and the `frame-ancestors` header for your host. The edits appear in **Changes**. Ship them with your next deploy. |
| GitHub | Checks that the team GitHub is connected. An admin connects it from the dialog. A developer sends a request to the admins instead. |
| Studio site | Registers the site for your team. |
| View keys | Optional. Uploads the keys your data views use, read from your local `.env`, encrypted. Your client never sees them. |
| Invite | Sends one invite per email with the Content editor role. A failed email does not stop the others. With no emails this step is skipped and nothing is sent. |

When it finishes, **Open in Studio** opens the site the way your client will see it. Owners, admins and developers can open it themselves, so you can set a Studio up without inviting anyone.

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

## The Handoff menu

**Handoff** in the top bar, right of **Share**, lets your client edit the site's text and images, with no code and no access to your repo. It adds one line to your site and uses your team's GitHub. The client gets an email to sign in.

| State | What you see |
|---|---|
| Not set up | **Live site address** and **Client emails (optional)**. Invalid emails are listed under the field. When your data views use keys from `.env`, a checkbox (on by default) uploads them encrypted; your client never sees them. |
| Waiting for deploy | "Almost there: deploy your site so the change goes live." Press **Check again** after you deploy, or **Run setup again** to redo the setup. |
| Ready | "Your client can edit this site", **Open in Studio**, and **Invite someone else** by one or more emails. |

Signed out, the menu says "Sign in to hand this site off to a client." The editor works without an account. Only owners and admins hand a site off; everyone else sees "Ask a team admin to hand this site off."

## If something goes wrong

The dialog opens at once with what it read from your project. Feega checks your account while you type.

| Message | What to do |
|---|---|
| Can't reach Feega right now | Try again in a moment. Your project is untouched. |
| Client invites aren't available on this Feega server yet | Nothing to do. The server has not shipped Studio yet. |
| Sign in to invite a client | Press **Sign in**, then **I have signed in**. |
| This project has no GitHub remote | Push the project to GitHub, then open Invite client again. |
