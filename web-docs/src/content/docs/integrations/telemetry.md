---
title: Telemetry
description: The anonymous usage counts Feega Inspect and npx feega send, exactly what they contain, and how to turn them off.
sidebar:
  order: 4
---

The Feega extension and `npx feega` send anonymous usage events. They tell us which features are
used, where people drop off, which agents and frameworks matter, and what breaks. Nothing is tied
to an account: signed-out use is counted the same way as signed-in use.

## What every event carries

| Field | Value |
|---|---|
| `install_id` | A random UUID created on first use. Not linked to an account. |
| `session_id` | A random UUID per opened panel (or per `npx feega` run). |
| `event` | One of the events listed below. |
| `ext_version` | Feega version. In Cloud, the version of the deployed web app. |
| `host` | The app the extension runs in, from its name and URL scheme: `vscode`, `cursor`, `windsurf`, `kiro`, `trae`, `void`, `pearai`, `vscodium`, `positron`, `antigravity`, `firebase_studio` or `other`. |
| `editor` | The host: `vscode`, `cursor`, `windsurf`, `vscodium`, `other` (another VS Code fork) or `npx`. |
| `os`, `arch` | Operating system family and CPU architecture. |
| `device` | `desktop`, `web` or `cli`. |
| `signed_in` | Whether an account is signed in. A boolean, never the account. |
| `framework`, `styling` | The detected framework and styling approach, as a fixed list of names. |
| `device_id` | A one-way hash of your machine ID, so the extension, `npx feega` and the desktop app on one computer count as one device. The raw ID is never sent. The Cloud uses a random ID kept in the browser instead. |

The server adds country, region and city from the request. It does not store the IP address.

To see the `device_id` of your computer, run `npx feega device-id`. A team can list its own devices in its statistics so they are left out of the numbers.

## Device details

Sent with `install` and `opened`, as ranges, never exact values.

| Field | Value |
|---|---|
| `node_major` | The Node.js major version. |
| `cpu_bucket` | CPU count range: `1-2`, `3-4`, `5-8`, `9-16`, `17+`. |
| `ram_bucket` | Memory range in GB: `<=4`, `<=8`, `<=16`, `<=32`, `32+`. |
| `host_version` | The VS Code version, in the extension only. |
| `viewport_bucket` | Cloud only: window width range, `<640`, `<1024`, `<1440`, `1440+`. |
| `browser`, `browser_major`, `form_factor` | Cloud only: browser family (`chrome`, `safari`, `firefox`, `edge`, `other`), its major version and `mobile`, `tablet` or `desktop`. The server reads them from the request and does not store the user agent. |

## Project details

Sent once per session with `project_detected`.

| Field | Value |
|---|---|
| `framework_version` | The major version of the detected framework. |
| `package_manager` | `npm`, `pnpm`, `yarn` or `bun`, from the lockfile. |
| `monorepo`, `typescript` | `true` or `false`. |
| `size_bucket`, `component_bucket` | Tracked files and component files as ranges: `<50`, `<200`, `<1000`, `1000+`. |
| `repo_host` | `github`, `gitlab`, `bitbucket`, `other` or `none`. |
| `repo_visibility` | `public`, `private` or `unknown`. For GitHub remotes Feega makes one unauthenticated request to `api.github.com/repos/{owner}/{repo}` (200 is public, 404 is private) and caches the answer for the day. |
| `repo_name` | `owner/repo`, only for a public GitHub repository. For a private one, only when you are signed in. |
| `repo_hash` | For private and unclassified repos: a salted one-way hash of the normalized remote URL, so distinct projects can be counted. The name, owner and URL are never sent. |
| `repo_default_branch` | Cloud only, for a repository your GitHub connection lists. |

## Events

| Event | When | Extra fields |
|---|---|---|
| `install` | First run on a machine. | `ci`, `tty`, `container`, `launched_by` |
| `opened` (the editor panel opened), `session_start`, `session_resume`, `session_end` | A session starts, resumes after 30 minutes away, ends. | `opened`: `ci`, `tty`, `container`, `launched_by`; `session_end`: `duration_ms`, `edit_count`, `diff_count`, `lines_added`, `lines_removed`, `files_count` |
| `project_detected` | A project is recognised. | `framework`, `styling` |
| `preview_ready` | The preview loaded. | |
| `no_project`, `framework_unsupported`, `dev_server_failed` | The preview could not start: no app found, no dev script for the framework, or the dev server failed. | `error_class` (`no_package`, `no_script`, `install_failed`, `install_cancelled`, `install_skipped`, `missing_deps`, `port_in_use`, `missing_module`, `syntax`, `exited`, `timeout`, `unreachable`, `attach_declined`, `not_web`), `framework` |
| `element_selected` | An element was selected. | |
| `edit` | A change was written to your source. | `edit_kind`, `target`, `prop_category`, `file_ext`, `lines_added`, `lines_removed`, `files_count`, `breakpoint`, `state`, `source`, `agent`, `impact` |
| `first_edit` | The first change on this machine. | |
| `edit_reverted` | A change was undone or reverted. | `source`, `agent` |
| `breakpoint_switch`, `state_switch` | You switched breakpoint or state. | `breakpoint`, `state` |
| `library_insert` | A library item was inserted. | `library_item` (the catalog id), `library_category`, `tier` |
| `copy_for_agent` | You copied a change for an agent. | |
| `focus_opened` | Focus mode opened. | `variant` (`focus`), `mode`, `framework` |
| `focus_props_changed` | Props were changed in focus mode, once per control kind when focus closes. | `control`, `prop_count` (a number, never the prop names or values) |
| `focus_variants_shown` | The variants grid was shown in focus mode. | |
| `ai_chat_created` | A chat was created. | `chat_count`, `live_count` (numbers only, never text) |
| `ai_agent_chosen`, `ai_session_started`, `ai_session_ended` | An agent was chosen; an AI session started or ended. | `agent`; on end: `message_count`, `tool_count`, `duration_ms` |
| `ai_config_changed` | A model or effort was picked in an AI chat. | `agent`, `category` (`model` or `thought_level`), `choice` (the value id the agent lists, such as a model id) |
| `ai_message_sent`, `ai_first_response` | A message was sent; the first reply arrived. | `agent`; first response: `duration_ms` |
| `ai_tool_call`, `ai_permission`, `ai_cancel`, `ai_session_error` | Agent activity. | `agent`; permission: `outcome` (`allow` or `reject`); error: `error_class` (`agent_not_installed`, `agent_not_logged_in`, `agent_rate_limited`, `agent_timeout`, `agent_spawn_failed`, `agent_protocol`, `agent_crashed`, `agent_network`, `agent_failed`) and `error_hint`: the first line the agent wrote before it failed, cut to 120 characters, with paths, URLs, emails and numbers removed |
| `onboarding_started`, `onboarding_step`, `onboarding_finished`, `onboarding_skipped` | Onboarding progress. | `step` (`welcome`, `agent`, `local_agents`, `agents`, `sign_in`, `live_share`, `relay`, `support`), `outcome` (`viewed`, `completed`, `skipped`), `choice` (`mcp`, when the MCP setup command is copied) |
| `sign_in_prompted`, `sign_in`, `sign_out` | Account prompts and changes. | |
| `share_action`, `cloud_action` | Share and Feega Cloud use. | `action` |
| `mcp_tool_call` | An MCP tool was called. | `tool` (the tool name only) |
| `mcp_opened` | `npx feega mcp` started. It replaces `opened` and `session_start` for MCP processes, so agent launches are not counted as editor opens. | |
| `mcp_session` | An MCP client connected, to `npx feega mcp` or to `oh.feega.app/mcp`. | `agent` (the client, normalised to a known name or `other`; never the raw name or version) |
| `setup_applied`, `setup_failed`, `skill_hint_shown`, `skill_installed`, `plugin_installed` | Project setup and skills. | `error_class` on failure |
| `support_action` | A support link was used. | `item` |
| `error_host`, `error_webview` | An unhandled exception, reported once per session for each distinct error. | `error_class`, `area`; webview errors, and Cloud boot errors, also `error_hint`: the name of the source file and the message cut to 120 characters, with paths, URLs, emails and numbers removed |

## Field values

All values are fixed lists or short identifiers, never free text.

| Field | Values |
|---|---|
| `edit_kind` | `text`, `style`, `image`, `attribute`, `structure`, `template`, `other` |
| `target` | `tailwind_class`, `scoped_css`, `inline_style`, `text`, `markup`, `library_insert`, `detach` |
| `prop_category` | `spacing`, `typography`, `color`, `layout`, `size`, `border`, `effect`, `text_content` |
| `file_ext` | The extension only: `tsx`, `jsx`, `ts`, `js`, `vue`, `svelte`, `astro`, `html`, `css`, `scss`, `sass`, `less`, `md`, `mdx`, `other` |
| `breakpoint` | `base`, `sm`, `md`, `lg`, `xl`, `2xl`, `custom` |
| `state` | `default`, `hover`, `focus`, `active`, `disabled`, `dark`, `other` |
| `source` | `manual`, `ai`, `revert` |
| `impact` | `local`, `shared`, `global` |
| `styling` | `tailwind`, `css_modules`, `scss`, `styled_components`, `plain_css`, `inline`, `other` |
| `area` | `host`, `webview`, `ai`, `edit`, `preview`, `library`, `cloud`, `mcp`, `other` |
| `item` | `star`, `follow_x`, `discord`, `coffee`, `share` |
| `tier` | `free`, `pro` |
| `mode` | `mount` (the component runs live), `snapshot` (a frozen copy of the element) |
| `control` | `select`, `toggle`, `text`, `number`, `children` |
| `library_category` | `section`, `component`, `app` |
| `framework` | `sveltekit`, `nuxt`, `astro`, `react-router`, `next`, `gatsby`, `angular`, `cra`, `vite`, `generic` |
| `error_hint` | At most 120 characters of an error message, after paths, URLs, email addresses and numbers are removed. |
| `agent`, `library_item`, `tool`, `error_class`, `action` | A short identifier of letters, digits and `_ . : -`. A path or a sentence is rejected by the server. |
| `ci`, `tty`, `container` | `true` or `false`: whether a CI environment variable is set, stdout is a terminal, and the process runs in a container. |
| `launched_by` | What started Feega: an orchestrator (`orca`, `conductor`), an agent (`claude_code`, `cursor`, `codex`, `gemini`), a terminal or editor (`warp`, `zed`, `jetbrains`, `vscode`) or `terminal`. Read from the presence of the tool's environment variables, never their values. Setting `FEEGA_SOURCE` to one of these names overrides the detection. |
| `lines_added`, `lines_removed`, `files_count`, `diff_count`, `message_count`, `tool_count`, `prop_count` | Numbers only. |

Events are batched, sent every few minutes and when the session ends. A failed send is retried with
the next batch and never slows the editor.

## What is never collected

Code, class names, property values, text, file names and paths (only the extension of a changed file), folder names, URLs, commit messages, branch names of private repositories, prompts and agent replies, your account or email. A repository name is sent only as described under project details.

## Turn it off

- **Extension:** set `feegaInspect.telemetry` to off in Settings. It is also off whenever VS Code
  telemetry is off (`telemetry.telemetryLevel` set to `off`).
- **`npx feega`:** set `FEEGA_TELEMETRY=0`, `DO_NOT_TRACK=1` or `FEEGA_INTERNAL=1` in the environment. The
  `feegaInspect.telemetry` entry in `.feega/settings.json` works too. A local build with the placeholder
  version `0.3.0` or `0.0.0` sends nothing unless `FEEGA_TELEMETRY=1`.

- **Cloud:** the browser setting Do Not Track, or `localStorage['feega-telemetry'] = '0'`.

Turning it off takes effect immediately and discards anything not yet sent.
