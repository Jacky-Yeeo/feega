---
title: Account
description: Signing in to Feega is optional.
sidebar:
  order: 2
---

Everything works without an account. Signing in connects Feega to your account, for the cloud features that come later.

Sign in from the Feega logo menu in the editor: **Sign in to Feega** opens your browser. You can cancel while it waits. **Sign out** clears the session.

From a terminal, run `npx feega sign-in`. Your browser opens, you approve, and the browser hands the sign-in back to your computer by opening a one-time link on `127.0.0.1`: no browser setting is needed. The page that opens then says you can close the tab.

If the browser does not reach your computer within 90 seconds, or you run `npx feega sign-in --device`, the terminal prints a short code and a link instead. Open the link on any device, sign in, and approve the code; the terminal signs in once you do.

With `npx feega`, the session is stored on your machine in `~/.config/feega/session.json`, readable only by you.

## Right after your first sign-in

Two questions appear, each answered with one tap: **What do you do?** (Developer, Designer, Founder or Other) and **Who do you build for?** (Just me, Clients, A startup or A larger company). The answers decide where you start: Clients point you to [Invite a client](/more/invite-client/) and Feega Studio, everyone else to the editor basics.

An **Invite your team** step follows, with up to five email addresses. Invitees join as Developers. If you build for clients you can invite them as Content editors instead. Both steps appear in the browser and in the editor tour, and both can be skipped. Signing in stays optional.

## Your name and picture

Open `oh.feega.app/app/settings/profile` to set your **first name** and **last name** and to upload a **photo**.

- **Name:** your first and last name are shown wherever you appear. Without them Feega shows the name from your sign-in provider, then the part of your email before the `@`.
- **Photo:** a PNG, JPG or WebP image. Feega crops it to a square in your browser before uploading, and the file is capped at 512 KB. **Remove** goes back to the picture from Google or GitHub, and to your initial if there is none.
- **Where it shows:** the account menu and team list on the web, the circles next to **Share** and the **Who is here** list in the editor, Feega Cloud sessions, and the people listed on a project.

A guest who opens a live link sees and is seen with the same name and picture. The link marks people outside your team as guests.

## Teams

While you are signed in, the Feega logo menu shows your current team. Choose another team there to switch. **Manage team** opens the team page at `oh.feega.app/app/team` in your browser, where you invite people, set roles and see the plan.

In the desktop app, the same switch and **manage** button are in **Settings**, under **team**.

The team you pick is saved on your account, the same as the team switcher on the web. It decides which team sees your projects and whose plan a shared link uses, in every editor you are signed in to. With one team, the menu shows its name and **Manage team**. Signed out, there is no team section.

## GitHub

Connect GitHub once to your Feega account and it holds on every surface: Feega Cloud in the browser, the desktop app, the editor and the remote MCP. Cloud no longer asks you to connect GitHub in each browser or session.

Open **Connect GitHub** in the Feega logo menu, or **Settings** in the desktop app, under **GitHub**. Both open `oh.feega.app/app/settings/github` in your browser. There you connect with GitHub, install the Feega GitHub App on the accounts and repos Feega may reach, and see who you are connected as. Once connected, the menu reads **GitHub: connected as @you**.

- **Manage repos on GitHub** opens the App installation on GitHub, where you add or remove repos.
- **Refresh from GitHub** reads your installations again, for example after you install the App on another account.
- **Disconnect** forgets the connection on every surface. The App stays installed on GitHub until you remove it there.

Feega stores your GitHub user, the installations you can reach and the sign-in token, which is encrypted. The remote MCP `edit_file` commits only to repos on installations your account is connected to. If you have not connected, it answers with a link to the settings page.

## Projects across devices

While you are signed in, the editor tells your team which project you have open, so everyone sees one entry per project, whoever opened it and wherever.

- **What is sent:** the project name, its framework, the GitHub repository (`owner/name`) and the branch, and your computer's name, for example "Andreas MacBook Pro". The folder path never leaves your computer.
- **Who sees it:** the members of your team. Projects with a GitHub repository are matched by repository, so the same project opened on two computers is one entry. A project without a repository belongs to the person who opened it, and the team sees it by its name.
- **Presence:** every minute the editor reports that you are working on the project, on a computer or in the browser. A person counts as working if the last report is under three minutes old. The last time someone saved an edit to the source is kept too.
- **Links:** a link you share from a project is listed under that project.

Signed out, nothing is reported. A failed report never interrupts editing. This works the same in the VS Code extension, `npx feega`, the desktop app and the browser editor.
