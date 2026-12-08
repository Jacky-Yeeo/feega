import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { AskKind, HOME_ROUTE, Level, ROOT_PATH, SUMMARY_MAX_CHARS, SayKind, Viewport, levelAllows, type AskArgs } from '../../../../packages/share-protocol/src/ask';
import type { AppChoice } from '../../../../packages/share-protocol/src/apps';
import { Access } from '../../../../packages/share-protocol/src/file-path';
import { AuditResult, Phase, ProjectSandbox, Surface, ToolRefusal, type Caller, type Landed, type McpPorts, type ProjectInfo, type ProjectListing } from './ports';
import { MAX_READ_CHARS, READS_FEEGA, WRITES_FEEGA, json, mustEdit, pathOf, projectField, projectOf, replaced, text, type Outcome, type Tool } from './tool-kit';
import { wake } from './wake';

type Context = { ports: McpPorts; caller: Caller; project: ProjectInfo };

type ProjectTool = {
  name: string;
  title: string;
  description: string;
  hints: ToolAnnotations;
  level: Level;
  input: z.ZodRawShape;
  act: (context: Context, input: any) => Promise<Outcome>;
};

const DEFAULT_GRANT = Level.Write;
const UNKNOWN_CLIENT = 'unknown';
const MS_PER_S = 1000;
const SAID_PREVIEW_CHARS = 200;
const notOpen = (name: string) => `${name} is not open. Call feega_open with project ${name}, then try again. Use the same project name in every call.`;
const notRunning = (name: string) => `${name} is not running; call \`feega_open\` first`;
const HEADLESS_NOTE = "This is a headless render of the home page with the light theme, not the user's view: no editor is open. Pass route and viewport to choose a page; ask the user to open the project in Feega for their own view.";
const NO_SHOT = 'No screenshot came back. The app may not be running: call feega_open, then try again.';
const NEEDS_SNIPPET = 'Pass either content (the whole new file) or old_text and new_text (one exact snippet to replace).';

type Redaction = (value: unknown) => unknown;

const sizeOf: Redaction = (value) => `${String(value).length} characters`;

const preview: Redaction = (value) => String(value).slice(0, SAID_PREVIEW_CHARS);

const REDACTED_ARGS: Record<string, Redaction> = { content: sizeOf, old_text: sizeOf, new_text: sizeOf, text: preview };

const redacted = (input: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(input).map(([key, value]) => [key, REDACTED_ARGS[key]?.(value) ?? value]));

const NOT_ALLOWED: Record<Level, string> = {
  [Level.Read]: 'read the project',
  [Level.Write]: 'change the project',
  [Level.Execute]: 'run commands',
  [Level.Admin]: 'administer the project'
};

function allowed({ grant = DEFAULT_GRANT }: Caller, level: Level): void {
  if (!levelAllows(grant, level)) {
    throw new ToolRefusal(`This connection is not allowed to ${NOT_ALLOWED[level]}. Remove the Feega connector in Claude and add it again to grant access.`);
  }
}

async function ask({ ports, caller, project }: Context, kind: AskKind, args?: AskArgs): Promise<Landed> {
  const answer = await ports.live.ask(project, caller, kind, args);
  if (!answer) {
    throw new ToolRefusal(notOpen(project.name));
  }
  if (answer.error) {
    throw new ToolRefusal(answer.error);
  }

  return answer;
}

const resultOf = (error: unknown): AuditResult => (error instanceof ToolRefusal ? AuditResult.Refused : AuditResult.Failed);

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function noted({ ports, caller }: Pick<Context, 'ports' | 'caller'>, project: ProjectInfo, tool: string, input: Record<string, unknown>, started: number, outcome: { result: AuditResult; detail: string }): Promise<void> {
  try {
    await ports.audit.record({ orgId: project.orgId, userId: caller.userId, client: caller.client ?? UNKNOWN_CLIENT, projectId: project.id, tool, args: redacted(input), durationMs: ports.clock.now() - started, ...outcome });
  } catch {
    return;
  }
}

function projectTool(def: ProjectTool): Tool {
  const { act, level, input: shape, ...rest } = def;

  return {
    ...rest,
    input: { project: projectField, ...shape },
    run: async (ports, caller, input) => {
      const started = ports.clock.now();
      const project = await projectOf(ports, caller, input.project);

      try {
        allowed(caller, level);
        if (level !== Level.Read) {
          mustEdit(caller, project);
        }
        const out = await act({ ports, caller, project }, input);
        await noted({ ports, caller }, project, def.name, input, started, { result: AuditResult.Ok, detail: '' });

        return out;
      } catch (error) {
        await noted({ ports, caller }, project, def.name, input, started, { result: resultOf(error), detail: reasonOf(error) });
        throw error;
      }
    }
  };
}

const waitedText = (waitedMs: number) => (waitedMs < MS_PER_S ? 'it was already awake' : `woke in ${Math.round(waitedMs / MS_PER_S)} s`);

const pausedText = (paused: string | null) => (paused ? ` To make room Feega paused ${paused}, and told the user.` : '');

const appsText = (apps: AppChoice[]) => (apps.length ? ` Choose one of ${apps.map(({ dir, framework }) => `${dir} (${framework})`).join(', ')}, ask the user which if it is not obvious, then call feega_open again with app set to its folder.` : '');

const appDownText = (appDown: string | null, apps: AppChoice[]) => (appDown ? ` The app is NOT running, so there is no preview: ${appDown}${appsText(apps)} Tell the user why; the files can still be read and edited.` : '');

const READY_TEXT = (name: string, woke: { waitedMs: number; paused: string | null; appDown: string | null; apps: AppChoice[] }) =>
  `${name} is ready (${waitedText(woke.waitedMs)}).${pausedText(woke.paused)}${appDownText(woke.appDown, woke.apps)} Next: call feega_context to see which page and element the user is on, tell the user what you are about to do with feega_say (kind note), then use feega_search or feega_list_files to find the code.`;

const STILL_WAKING = (name: string) => `${name} is still waking. Call feega_open again to keep waiting.`;

const ACTIVITY: Record<ProjectSandbox, number> = {
  [ProjectSandbox.Running]: 3,
  [ProjectSandbox.Starting]: 2,
  [ProjectSandbox.Paused]: 1,
  [ProjectSandbox.NeverOpened]: 0
};

const activeFirst = (a: ProjectListing, b: ProjectListing): number =>
  ACTIVITY[b.sandbox] - ACTIVITY[a.sandbox] || Number(b.attached) - Number(a.attached) || (b.lastEditedAt ?? '').localeCompare(a.lastEditedAt ?? '');

const PROJECTS: Tool = {
  name: 'feega_projects',
  title: 'List Feega projects',
  hints: READS_FEEGA,
  description:
    "Lists the user's Feega projects with their repo, sandbox state (running, starting, paused or never opened), whether an editor or live share is attached, how many people are viewing, and the last edit. Active projects come first. Call this first when the user asks what is open, connected or available. It answers without waking anything. Then call feega_open with the name of the project to work on.",
  input: {},
  run: async ({ projects }, { orgIds }) => {
    const all = orgIds.length ? await projects.list(orgIds) : [];

    return json([...all].sort(activeFirst).map(({ id, name, repo, branch, sandbox, attached, viewers, lastEditedAt, lastEditedBy }) => ({ id, name, repo, branch, sandbox, attached, viewers, lastEditedAt, lastEditedBy })));
  }
};

const OPEN: ProjectTool = {
  name: 'feega_open',
  title: 'Open the project',
  hints: WRITES_FEEGA,
  level: Level.Write,
  description:
    'Wakes the project\'s Cloud sandbox and waits until it is ready, up to 90 seconds. Call this FIRST for any task on a project, before every other feega_ tool: a sleeping project answers nothing. If it says the project is still waking, call it again. If the repository holds several apps and none is running, it lists them: call it again with app set to the folder of the one to open. When it is ready, call feega_context to see where the user is, then tell the user your plan with feega_say.',
  input: { app: z.string().optional().describe('The folder of one app, e.g. apps/web, when the repository holds several. Leave it out to keep the one already open.') },
  act: async ({ ports, caller, project }, { app }: { app?: string }) => {
    const woke = await wake(ports, project, caller, app);

    return text(woke.ready ? READY_TEXT(project.name, woke) : STILL_WAKING(project.name));
  }
};

const LIST_FILES: ProjectTool = {
  name: 'feega_list_files',
  title: 'List files',
  hints: READS_FEEGA,
  level: Level.Read,
  description: 'Lists the files of the project, or of one folder. Use it to see where things live before you read. Call feega_open first so the project is awake.',
  input: { path: z.string().optional().describe('A folder inside the project, e.g. src/routes. Leave it out for the whole project.') },
  act: async (context, { path }) => text((await ask(context, AskKind.ListFiles, { path: path === undefined ? ROOT_PATH : pathOf(path, Access.Read) })).text ?? '')
};

const SEARCH: ProjectTool = {
  name: 'feega_search',
  title: 'Search the code',
  hints: READS_FEEGA,
  level: Level.Read,
  description: 'Searches the text of the project files, ignoring case, and returns up to 50 hits as path:line: text. Prefer it to reading many files: search a few words of what the user mentions, such as the headline. Call feega_open first so the project is awake.',
  input: { query: z.string().min(1).describe('The text to look for'), path: z.string().optional().describe('Only look inside this folder') },
  act: async (context, { query, path }) => text((await ask(context, AskKind.SearchFiles, { path: path === undefined ? ROOT_PATH : pathOf(path, Access.Read), query })).text ?? '')
};

const READ_FILE: ProjectTool = {
  name: 'feega_read_file',
  title: 'Read a file',
  hints: READS_FEEGA,
  level: Level.Read,
  description: 'Reads one file as it is right now in the user\'s editor, including edits not yet committed. Read a file before you edit it. Call feega_open first so the project is awake.',
  input: { path: z.string().describe('Path inside the project, e.g. src/routes/+page.svelte') },
  act: async (context, { path }) => {
    const content = (await ask(context, AskKind.ReadFile, { path: pathOf(path, Access.Read) })).text ?? '';

    return text(content.length > MAX_READ_CHARS ? `${content.slice(0, MAX_READ_CHARS)}\n[truncated]` : content);
  }
};

async function contentOf(context: Context, path: string, input: { content?: string; old_text?: string; new_text?: string }): Promise<string> {
  if (input.content !== undefined) {
    return input.content;
  }
  if (input.old_text === undefined || input.new_text === undefined) {
    throw new ToolRefusal(NEEDS_SNIPPET);
  }

  return replaced((await ask(context, AskKind.ReadFile, { path })).text ?? '', input.old_text, input.new_text);
}

const EDIT_FILE: ProjectTool = {
  name: 'feega_edit_file',
  title: 'Edit a file',
  hints: WRITES_FEEGA,
  level: Level.Write,
  description:
    "Edits one file through the Feega host: the change shows live in the user's editor and lands in its undo history, so the user can undo it. Pass old_text and new_text for one small replacement (old_text must appear exactly once), or content for a whole new file. Always pass summary, one short line the user reads. It returns a step number: pass it to feega_undo to revert. If the user changed the file after you read it, the edit is refused: read it again. Call feega_open first so the project is awake.",
  input: {
    path: z.string(),
    summary: z.string().min(1).max(SUMMARY_MAX_CHARS).describe('One line: what changed and why, e.g. Shorten the hero headline'),
    content: z.string().optional().describe('The whole new file'),
    old_text: z.string().optional().describe('An exact snippet that appears once in the file'),
    new_text: z.string().optional().describe('What replaces old_text')
  },
  act: async (context, input) => {
    const path = pathOf(input.path, Access.Write);
    const content = await contentOf(context, path, input);
    const landed = await ask(context, AskKind.WriteFile, { path, content, summary: input.summary });

    return text(`${path}: ${landed.text}. It is live in the user's editor. To revert it, call feega_undo with the step number.`);
  }
};

async function editorShot(context: Context): Promise<string | null> {
  const places = await context.ports.live.places(context.project);
  if (!places.some((place) => place.surface === Surface.Cloud)) {
    return null;
  }

  try {
    return (await ask(context, AskKind.Screenshot)).png;
  } catch (failure) {
    if (failure instanceof ToolRefusal) {
      return null;
    }
    throw failure;
  }
}

const SCREENSHOT: ProjectTool = {
  name: 'feega_screenshot',
  title: 'Screenshot of a page',
  hints: READS_FEEGA,
  level: Level.Read,
  description:
    "A screenshot of the app, rendered in the project's sandbox with a headless browser: it works with no editor open. Pass route to see a page, e.g. /about or /wiki/en/guides/start (feega_routes lists them with example slugs), and viewport mobile or desktop. Leave both out to see the preview the user has open in the browser editor, or the home page when none is open. Use it after an edit to check the result. Only for a project you already opened with `feega_open`. Never use it to discover which projects are open.",
  input: {
    route: z.string().optional().describe('A path of the app, starting with /, e.g. /pricing'),
    viewport: z.nativeEnum(Viewport).optional().describe('desktop (default) or mobile')
  },
  act: async (context, { route, viewport }) => {
    if ((await context.ports.sandbox.status(context.project)).phase !== Phase.Awake) {
      throw new ToolRefusal(notRunning(context.project.name));
    }

    const wantsView = route === undefined && viewport === undefined;
    const seen = wantsView ? await editorShot(context) : null;
    const png = seen ?? (await ask(context, AskKind.Render, { path: ROOT_PATH, route: route ?? HOME_ROUTE, viewport: viewport ?? Viewport.Desktop })).png;
    if (!png) {
      throw new ToolRefusal(NO_SHOT);
    }

    const image: Outcome = [{ type: 'image', data: png, mimeType: 'image/png' }];

    return wantsView && !seen ? [...image, ...text(HEADLESS_NOTE)] : image;
  }
};

const CONTEXT: ProjectTool = {
  name: 'feega_context',
  title: 'Where the user is',
  hints: READS_FEEGA,
  level: Level.Read,
  description:
    'Tells you what the user is looking at: for each open editor, the page route, the preview width and the selected element (source file and line, component, props), plus the routes of the app. Answers which page is open in a project. Call it right after feega_open, and again when the user says "this" or "here". Call feega_open first so the project is awake.',
  input: {},
  act: async (context) => text((await ask(context, AskKind.Context)).text ?? '')
};

const ROUTES: ProjectTool = {
  name: 'feega_routes',
  title: 'Pages of the app',
  hints: READS_FEEGA,
  level: Level.Read,
  description: 'Lists the pages of the app with their params and example slugs, e.g. /wiki/[lang]/[section]/[slug] with real values found in the content folders. Use an example as the route of feega_screenshot to see that page. Call feega_open first so the project is awake.',
  input: {},
  act: async (context) => text((await ask(context, AskKind.Routes)).text ?? '')
};

const UNDO: ProjectTool = {
  name: 'feega_undo',
  title: 'Undo an edit',
  hints: WRITES_FEEGA,
  level: Level.Write,
  description: "Reverts one of your edits by its step number (from feega_edit_file) through the editor's undo history. If the user changed that file since, it is refused and nothing of theirs is overwritten. Call feega_open first so the project is awake.",
  input: { step: z.number().int().min(0).describe('The step number feega_edit_file returned') },
  act: async (context, { step }) => text(`Step ${step}: ${(await ask(context, AskKind.Undo, { path: ROOT_PATH, id: step })).text}.`)
};

const SAY: ProjectTool = {
  name: 'feega_say',
  title: 'Message the user in Feega',
  hints: WRITES_FEEGA,
  level: Level.Write,
  description:
    'Shows a message to the user in the Feega editor, where they watch you work. Call it with kind note at the start of a task, with kind question when you need an answer (the user answers in this chat, not in Feega), and with kind done at the end with a short summary. One or two sentences, plain text with light markdown. Do not repeat what the step list already shows. Call feega_open first so the project is awake.',
  input: { text: z.string().min(1).describe('The message, one or two sentences'), kind: z.nativeEnum(SayKind).describe('note, question or done') },
  act: async (context, input) => {
    await ask(context, AskKind.Say, { path: ROOT_PATH, text: input.text, say: input.kind });

    return text('Shown to the user.');
  }
};

export const AGENT_TOOLS: Tool[] = [PROJECTS, ...[OPEN, CONTEXT, ROUTES, LIST_FILES, SEARCH, READ_FILE, EDIT_FILE, SCREENSHOT, UNDO, SAY].map(projectTool)];
