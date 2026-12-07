# Changelog

## 0.6.6

Share invites your team: your avatar and a + sit next to Share, and the Share menu explains live links, asks you to sign in when needed, and shows a QR code to open the app on your phone. A new onboarding presents live share and the relay with animated cursors and ends with a support step, and the desktop app has its own onboarding instead of the editor's. Claude sees the page you are on, your editor and whether you are in dark or light mode, and says when a screenshot is a headless render.

## 0.6.5

Feega Cloud opens more real repos: pick the app of a monorepo or its root, plain HTML folders, apps with native dependencies, and .env.example copied with the missing variables named. A dev server that cannot build says why in seconds instead of waiting, and a project whose app is down says so. Claude sees any page of a Cloud project, knows where you are and which projects are running. Cloud keeps only one base snapshot and removes leftovers on its own, project cards light up only while the sandbox runs, and test and development runs no longer count in stats.

## 0.6.4

Claude can work on your Feega Cloud projects through the Feega connector: it wakes the project, reads and edits files, and talks to you, while the editor shows each step live with undo. In Cloud, editors see the app's terminal, the Comments panel works without a separate sign-in, and the host keeps its credentials away from your app and its dependencies.

## 0.6.3

Feega Cloud sandboxes start faster on 2 vCPUs with Feega preinstalled, and a page that is still compiling shows a loader that retries on its own instead of an error. Opening a project again after a failed start replaces the leftover sandbox.

## 0.6.2

Feega Cloud now opens projects in a remote sandbox on every device, with the same install, framework detection and error messages as npx feega on your computer, including bun, broken lockfiles and apps that call their own APIs. The editor opens as soon as it is ready, failures say why, and sandboxes have per-account limits. Live share guests see when the host ends a session, ended sessions keep their styles, and shares started from an agent load for guests. Agent chat crashes report their real cause. Feega ships plugins for Cursor, Codex, Antigravity, Copilot, Kiro, OpenCode, Amp, Grok Build and Orca.

## 0.6.1

React apps with a plain stylesheet can be styled: Feega writes to the rule that defines the class, or adds one. Next.js apps written in .js and .jsx can be selected and edited. Text inside components such as a shadcn CardTitle is edited where it is used, and a dev server Feega did not start says so instead of editing the wrong line. Dev servers stop when Feega is killed. The Agent tab opens with a detected agent picked and the prompt at the bottom, with context, approvals and mode under +, and model and effort in one chip. Images can be attached by +, paste or drop, and stay in past messages. Feega Cloud opens projects on phones in a remote sandbox.

## 0.6.0

npx feega now always runs the latest version, installs missing dependencies on its own and finds your app in subfolders and monorepos. Run it where there is no project and it opens a Feega dashboard with your recent projects, Open project and New project; with a project found it asks whether to open it or the dashboard. The dashboard also opens in VS Code, Cursor and Windsurf from the activity bar, the folder menu and Feega: Open dashboard. Clear messages replace silent failures: an invalid package.json, an API without pages, a Python or static site, a missing dev script, a busy port, a crashed app. Selecting an element opens Style, and Design is now Tokens. Astro 7 apps can be selected and edited again. Esc keeps your text edit, rounded-full reads full, invalid colours are refused, shortcuts no longer fire while typing, and notices stack above the bottom bar. Live share is part of Feega Cloud, and the relay is hardened.

## 0.5.9

When the dev server stops, the editor says so and shows why, with the exit code and its last output. Feega restarts a server it started and reloads the preview, and after three stops in a minute it offers Restart. A server you started yourself gets a notice and a Let Feega start it button.

## 0.5.8

Share gives a Live link through the relay: anyone who signs in can edit, guests can watch with Not now, and "Only collaborators" needs Feega Cloud. Avatars next to Share show who is in the session, clicking one jumps to their page, component and selection, and guests can comment. The editor gets a thin bottom strip with Motion and a Logs panel for your dev server, a runtime indicator, a team switcher in the Feega menu, and update and font notices stacked in the left bar. Global colours, fonts, sizes, spacing, radii and shadows in Design are editable with the Style controls. Add an animation to any element, and reverting an edit that later edits depend on asks first. Profiles get a picture and a name, and GitHub connects once for the whole account. In /app, start a new project from a template in Feega Cloud and save it to GitHub later. Feega Cloud opens projects in their own tab with just the editor, can restart the app, warns before you lose unsaved work, repairs itself when an update leaves old data, and opens components, React Router and Vue apps at the right page. Client links work for SvelteKit apps on any adapter and need Feega Cloud. Claude can now read your selection, changes and a screenshot through the remote MCP.

## 0.5.7

One web app at oh.feega.app/app with the desktop app's look: your team's projects, who is working on each and where (running on a computer, editing in Cloud, Live link viewers), your links, and your team. The desktop app lists your team's projects too, with Open in browser, Clone and feega:// links. Use Feega from Claude, also on your phone, with the remote MCP connector at oh.feega.app/mcp. In the Style panel Enter keeps the field focused, and the border-radius warning no longer shows when the radius applies. Cloud shows one tab bar. Search: template and plugin pages merged into stronger pages, and feega.app redirects to www.

## 0.5.6

Search fixes for feega.app: one address for every page, cleaner sitemaps split by type, and docs pages no longer redirect.

## 0.5.5

Feega Cloud repairs itself: when a project fails to open, it clears its saved data and tries again, and old data is cleared after every update. The error screen now shows the cause first, also on Safari.

## 0.5.4

Feega Cloud is live: free for one editor, and from the second editor the Team plan at €15 per editor a month, with the code EARLY for 40% off forever. A Team page to invite people by email, set roles and manage the team. Share a Live link with anyone who signs in, or only with your collaborators. The dashboard lists your links, Live or Offline. Feega Cloud in the browser opens to everyone as a beta. A new editor layout with a full-width top bar and icon tabs, a blue Share button, and Cmd+Z that works in the preview. Visitors see Pages, Components and Design. `npx feega` in an empty folder offers to make a new app. Fixed share links that returned 404 for people outside your team, and more projects starting in Cloud.

## 0.5.0

Component collections: Feega, Retro desktop and Glitch, with a Retro desktop scene and animated glitch backgrounds. Library pages built from other library items start a new route with every section in its own file. The Library opens as a large dialog with kind, collection and plan filters, a live detail view with device sizes and light or dark, and live previews of Pro items too. The Add row gets its own Library button and a grouped menu for graphics, icons and logos. A Device option makes the preview follow the system theme. Apps behind a login keep you signed in across pages and tabs, and logging out applies everywhere. Open and Show diff in Changes open VS Code even when the `code` command isn't installed. The desktop marketplace opens components, pages and plugins in place. Fixed fragment and multi-root components showing as several rows in Layers, and onboarding showing twice after the desktop tour.

## 0.4.1

Feega reopens where you left off: tabs, page or component, left panel, theme and width. The editor shows what's new after an update and says when a newer npx version is out. The desktop app gets a marketplace with every plugin and component, each free component viewable live.

## 0.4.0

A Pages tab lists your routes, with real examples of dynamic routes from your source and generators, a custom slug row and your 404 page. Components open alone at full width, with variants, long, empty or missing props, and sample values from a dice button. A light and dark toggle, a phone frame preview, a text tag picker and an Add row in Layers. Plugins open in a searchable dialog with their own icons and credits; Phosphor icons join the set. Shortcuts work on any keyboard layout and Ctrl+Y redoes on Windows and Linux. Fixed dynamic pages built with entries() or getStaticPaths() listing their real slugs, and the desktop account menu flickering.

## 0.3.0

The Feega desktop app: signed for macOS, with a first-run tour, new projects from templates, automatic updates with an in-app notice, and builds for Windows and Linux. Notifications when a chat agent finishes or asks for permission. Edits to nested CSS rules in plain stylesheets are written to the source. A ShaderGradient community plugin. Typography controls get full-width rows. Fixed `npx feega` attaching to its own editor port.

## 0.2.19

Focus mode edits every kind of prop, applies them to the page, reads real Svelte and Astro values, says why it shows a snapshot, and opens at 100% on a grey canvas with zoom and a light/dark switch. A Classes panel edits plain CSS classes globally. The AI tab installs agent connectors once, adds more agents with their logos, sends the page you are on, and lets the agent take screenshots. The toolbar docks to an edge; notices have a close button. Fixed a duplicate body row in Layers and page styles in projects without a global stylesheet.

## 0.2.18

Focus mode opens one component in its own tab and mounts the real component in React, Vue, Svelte, Next.js, Nuxt and Astro, with Layers listing only its subtree. An AI tab chats with local coding agents (ACP): model and effort pickers, chats saved and run in parallel. Agent edits made straight on disk are listed. Send feedback in the Feega menu Help. Pixel icons and a support karma badge. Fixed stale Astro CSS after a first style edit.

## 0.2.17

Local MCP tools let Claude Code, Cursor and Codex read the element you selected and your changes. An agents step in onboarding sets them up. Copy for agent in Layers copies an element for your agent. Fixed a race in the launcher copy.

## 0.2.16

A Library item you insert is selected right away, ready to edit. The breakpoint trigger is styled like the other dropdowns.

## 0.2.15

An impact label in Properties says before you edit whether an edit stays on the element, changes a shared component (and in how many files) or has an unknown impact, with a diff to Apply first for the unknown ones.

Detach one instance of a shared component from the bar or the right-click menus. Spacing, size and radius snap to your theme; typed values are written exactly. Tailwind edits write into `cn()`, `clsx()`, `cva()`, template literals, Vue `:class` and Svelte `class={...}`, with valid variants for arbitrary widths and Tailwind v4 breakpoints.

npx feega ships the Library and starts with a clean session. Optional Support Feega checklist at the end of onboarding. Usage telemetry adds funnel and account events and stays off in CI. Fixes: the outline hides when its element is gone, the type size row wraps in a narrow panel, empty arbitrary values are never written.

## 0.2.14

Insert Pro library templates for Feega Cloud users. Attribute options and colour variables in Properties. New glass button template.

## 0.2.12

Right-click a layer to add a child or wrap it with a container. Drag elements from the Add menu onto Layers or the preview. Copy for agent stays reachable in a narrow Properties panel.

## 0.2.11

Onboarding shows once per device, shared by VS Code, npx feega and the desktop app.

## 0.2.0

New Feega: design in your codebase. Click any element of your running app, edit it like in Figma, and the change is written to your code.

Replaces the previous Feega canvas extension.
