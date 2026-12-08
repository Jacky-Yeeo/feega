---
title: Collaborate live
description: Share your running app with teammates who edit it with you, and review every change they make.
sidebar:
  order: 10
---

Share the app you are editing and teammates open it in their browser, see the same page and edit it from the same right bar. Their changes land in your files, so you keep one copy of the code and one history.

## Start a session

Click **Share** in the editor header. The popover shows **Live** or **Offline** next to the title.

- Signed out, it asks you to **Sign in to Feega**. The editor keeps working without an account. After you sign in, a team without seats sees the upgrade prompt below.
- Signed in without a seat, it says **Live share is part of Feega Cloud** and shows **Upgrade**, which opens your billing page. Nothing starts until the team has a subscription.
- Signed in with a seat and offline, name the project, choose who can open the link, then **Start live link**. **Anyone with the link** is selected every time. The first time, Feega explains that your dev server goes on the internet for the people you invite.
- While live, the popover shows the link, who can open it, who is here and when it ends. The link field has two buttons: **Open in a browser** opens it in a new tab, and **Copy link** copies it, showing a check mark for a moment. **Stop sharing** ends the session.

Opening the popover again while the session is live shows the same link: nothing starts twice.

## Who can open the link

- **Anyone with the link**: the visitor signs in to Feega with a free account and opens it, or chooses **Not now** on the sign-in page and joins as a **Guest**. A guest is always a viewer: they see the app live, the editing controls are off, and you see "Guest" in **Who is here**. Someone who signs in but is not on your team is a viewer too, until you make them an editor in **Who is here**. Members of your team who open the link are editors. Opening a link is free for everyone: viewers and guests never need a plan.
- **Only collaborators**: only members of your team can open it, and they must sign in: there is no guest option. Anyone else sees that the link is for collaborators only. See [Plans and editors](#plans-and-editors).

## Plans and editors

Live share and real-time collaboration are part of Feega Cloud: €15 per editor per month, €12 on the annual plan, a seat for every editor who shares. Content editors and viewers are always free and unlimited, so guests who open a link never cost a seat.

- Without a subscription, nobody on the team can start a Live link, alone or in a team. The editor keeps working on your computer.
- With a subscription, every editor shares by link or with collaborators only.
- A Live link that was already running when a subscription ends keeps running until it ends. Feega does not close it or delete anything.

An admin adds developers from the team page. Adding a developer raises the subscription by one seat, and removing one lowers it. Promoting a viewer to developer takes a seat too. On a team without a subscription, inviting a developer is refused, and a developer invite sent earlier joins as a viewer.

The session ends when you stop sharing, after 30 minutes with nobody in it, or at its time limit.

## Where the app runs

The bottom bar of the editor says where the app runs, next to the zoom controls:

- **Live** (orange) while you share a Live link. Hover it to see how many people are in.
- **Relaying** (orange) on a Live link you opened. Hover it to see whose device the app runs on.
- **Web runtime** (blue) in Feega Cloud, where the app runs in your browser.

On your own computer, with no link shared, nothing shows.

## Find your links again

There are two kinds of link. A **Live link** runs your app on your computer: others see and edit it live while your editor is open, and it works with every app Feega supports. A **Cloud link** runs the app in the browser in Feega Cloud, with no computer needed. It is in beta and works with some apps only. The Share panel creates Live links.

The dashboard at oh.feega.app lists the Live links you shared and the ones you opened, each marked **Live link**, with running links first. Each row shows the project, your role, who can open it and its status: **Live**, **Offline**, **Ended** or **Expired**. Your editor tells Feega every minute that it is still sharing. A link is **Offline** when it has not been heard from for three minutes: visitors see the last snapshot until you are back. **Open** reopens a live link, **Open last snapshot** an offline one, and **Copy link** copies one you shared. A link that is collaborators only shows as **Unavailable** once you leave the team, or if the host removed you.

## What everyone sees

In the account menu a visitor sees their own name and role, **Editor** or **Viewer**, never yours. **Sign out** opens the Feega account page in a new tab. A guest sees **Sign in** instead.

Each person gets a colour. Their selected element is outlined in that colour with their name, and their pointer is drawn on the preview. You see the guests this way in the editor, and guests see you and each other.

Everyone in the session also appears as a circle next to **Share**: up to two, then **+N**. It shows the person's [profile picture](/more/account/#your-name-and-picture), or a coloured circle with their initials. Hover one to see the name and role, and **Guest** for someone outside your team. Click one to land where that person is: the same page or the same component open on its own, their screen size and theme, and the element they selected. A guest can click the host's circle too. Nothing keeps following afterwards, so click again to catch up.

Members of your team who open the link are **Editors** and can edit. Guests who joined with **Not now** and signed-in visitors from outside your team are **Viewers** and can only look. In **Who is here** you can make a signed-in person an editor or a viewer, or remove them. A guest always stays a viewer.

## Comments

Anyone who signs in, **Editor** or **Viewer**, sees the **Comments** tab, last in the left bar. Select an element and press **C** or click **Comment** to leave one, or **Reply** under a comment. The comment carries the author's own name and shows at once in your editor, where **Comments** lights up with a count, and in everyone else's. Guests who joined with **Not now** can read comments but not write them. Only you can resolve a comment or publish a review round.

## Edits are applied by you, in order

Guest edits reach your editor over the connection and are applied one at a time in the order they arrive, the same way your own edits are. Two people can edit different elements at once. If a second person starts editing an element someone else is editing, they are told who holds it and their edit is refused until the first person moves on.

An edit that may change more than the element, such as a rule in a global stylesheet or a class that comes from props, is not applied on its own. It shows in your editor with the guest's name and the diff. **Apply** writes it; **Cancel** drops it. The guest sees that it is waiting for you and cannot approve their own edit.

## Review and undo

Every applied guest edit appears in the **Changes** list with the name of the person who made it. **Revert** undoes it like any of your own edits.

## When you go offline

If your editor loses its connection, guests who open the link see that the host is offline instead of the app. When the session is over they see the snapshot of the page taken when you stopped, read only, with the comments and review rounds.
