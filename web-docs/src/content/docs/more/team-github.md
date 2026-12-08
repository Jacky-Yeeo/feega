---
title: Team GitHub
description: One GitHub connection for the whole team, connected by an admin and used by Cloud, the editor, Studio and MCP.
sidebar:
  order: 10
---

The GitHub connection belongs to the team, not to a person. An admin connects it once, and everyone in the team uses it.

## Connect and disconnect

An admin opens `oh.feega.app/app/settings/github` (or **Studios**) and chooses **Connect GitHub**, then installs the Feega GitHub App on the accounts and repositories the team works on. **Refresh from GitHub** updates the installations. **Disconnect** removes the connection for the whole team. Only owners and admins can do any of this. Developers and other roles see on **Studios** whether the team is connected and who connected it, and are asked to ask an admin when it is not.

## Who uses it

| Role | Uses the connection |
|---|---|
| Admin, developer | In Feega Cloud, the editor, the Feega MCP and commits. |
| Content editor | Only through Studio and the extension, which commit for them. They never hold a token. |
| Viewer | Does not use it. |

## If you connected GitHub before

A GitHub connection made by one person before this change moves to the team the first time the team's connection is read. The most recent one wins. The team keeps a record of who connected it and of anyone else who had a connection. Nothing to do on your side.
