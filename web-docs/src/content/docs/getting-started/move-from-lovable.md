---
title: Move a Lovable site to Feega
description: Sync a Lovable project to GitHub, clone it, edit it visually with Feega and hand it to a client. The code stays yours.
sidebar:
  order: 7
---

A Lovable project is code. Feega edits that code visually, so you stop re-prompting for every spacing fix, and the client can change copy on the live site afterwards.

## Before you start

- Lovable's GitHub sync creates a new repository from your project. You cannot link an existing repository. See [Lovable's GitHub docs](https://docs.lovable.dev/integrations/github).
- Lovable's FAQ says newer apps use TanStack Start and older ones use React with Vite, with no choice of another framework. See the [Lovable FAQ](https://docs.lovable.dev/introduction/faq). Feega is tested on [React with Vite](/frameworks/react-vite/). TanStack Start is not on the [supported list](/frameworks/supported-frameworks/), so check which stack your project uses first. For a TanStack Start project, Feega might still open it, but we have not tested it and do not promise edits will be written.
- Node 20 or newer, and Git.

## Steps

1. **Sync to GitHub.** In Lovable, connect GitHub and let it create the repository. Lovable syncs one branch, the repository's default branch unless you switch it.
2. **Clone it.** Lovable gives HTTPS, SSH and GitHub CLI clone URLs. Clone the repository to your machine.
3. **Open it with Feega.** In the project folder run:

   ```bash
   npx feega
   ```

   Feega installs the dependencies on the first run, starts its own dev server and opens the editor. In a terminal it asks what to open: choose the project. It may also ask once whether to install the `feega` command with `npm i -g feega`. Answer as you like, it changes nothing in the project.

   There is no setup step for a Vite app. When Feega starts the dev server itself it maps elements to source. The `feega-source-map` plugin is only needed if you start the dev server yourself and want Feega to attach to it. See [Map elements to source](/integrations/source-map/).
4. **Edit visually.** Click an element, change it, and the edit is written to the component. Check **Changes** for the diff. See [React with Vite](/frameworks/react-vite/) for what is written and the limits. If the project uses Tailwind, see [Tailwind](/styling/tailwind/).
5. **Commit and push.** Use **Commit & push** in the Changes tab. See [Commit and push](/editing/commit-and-push/). Push to the branch Lovable syncs.
6. **Hand it to the client.** Connect your team's GitHub, then register the site under **Studios** with its address, repository and branch. See [Team GitHub](/more/team-github/) and [Feega Studio](/more/site-editor-extension/). The **Handoff** button writes the script and header for Next.js, Astro, SvelteKit and plain HTML. Vite is not on its list, so for a Vite app add the line to `index.html` yourself, before you deploy:

   ```html
   <script src="https://oh.feega.app/feega-site.js" defer></script>
   ```

   Your host must also send `Content-Security-Policy: frame-ancestors https://oh.feega.app`. Then invite the client as a **Content editor**.
7. **Deploy where you like.** The repository is a normal Vite project. Vercel, Netlify or any static host builds it.

## Caveats

- **Lovable and your edits.** Lovable pulls changes you push to the synced branch. If its notification is missed the commits do not appear until you push another commit. Commits on other branches do not sync until merged. Both are in [Lovable's GitHub docs](https://docs.lovable.dev/integrations/github). If you keep prompting in Lovable after editing in Feega, pull before you edit.
- **The backend stays as it is.** Lovable apps use a PostgreSQL database through Lovable's backend or your own Supabase project. Feega edits the front end and does not move or change the database. Lovable says the database is exported separately and the export does not include stored files, Edge Function code or secrets.
- **Text from the database is locked in Studio.** Studio edits text that is written in the code. See [Feega Studio](/more/site-editor-extension/).
- **Elements from `.map` share one source line** and cannot be moved one by one.
