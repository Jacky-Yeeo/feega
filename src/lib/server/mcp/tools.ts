import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { AskKind, type Answered, type AskArgs } from '../../../../packages/share-protocol/src/ask';
import { Access, guardedPath } from '../../../../packages/share-protocol/src/file-path';
import { AGENT_TOOLS } from './agent-tools';
import { MAX_READ_CHARS, READS_FEEGA, READS_GITHUB, WRITES_GITHUB, json, mustEdit, pathOf, projectField, projectOf, replaced, text, type Outcome, type Tool } from './tool-kit';
import { Surface, ToolRefusal, type Caller, type CloudLink, type CloudPort, type Landed, type McpPorts, type Place, type ProjectInfo, type RepoTarget } from './ports';

const COMMIT_PREFIX = 'Edit via Feega MCP: ';
const NO_SESSION = 'Nothing is open to ask. Open the project in Feega locally and start a Live link, or open it in the browser editor at oh.feega.app, then ask again.';
const NO_SELECTION = 'Nothing is selected in the open session.';
const NO_CHANGES = 'The open session has no unsaved changes.';
const NO_SHOT = 'The open session did not return a screenshot. Make sure the preview is visible.';
const NO_SESSION_FOR_GITHUB = 'No Feega session is open for this project, so the change went to GitHub. Call open_project to give the user a link that opens it live.';

const LANDED_ON: Record<Surface, string> = {
  [Surface.Relay]: "the user's computer (Live link)",
  [Surface.Cloud]: 'the Feega Cloud tab'
};

type FileInput = { path: string; content?: string; old_text?: string; new_text?: string };

function targetOf({ repo, branch }: ProjectInfo, { userId }: Caller): RepoTarget {
  if (!repo) {
    throw new ToolRefusal('This project has no GitHub repo. Push it to GitHub from Feega first.');
  }

  return { repo, branch: branch ?? 'main', userId };
}

function snippetOf({ old_text, new_text }: FileInput): { oldText: string; newText: string } {
  if (old_text === undefined || new_text === undefined) {
    throw new ToolRefusal('Pass either content (the whole new file) or old_text and new_text (one exact snippet to replace).');
  }

  return { oldText: old_text, newText: new_text };
}

async function contentOf(ports: McpPorts, target: RepoTarget, input: FileInput): Promise<string> {
  if (input.content !== undefined) {
    return input.content;
  }
  const { oldText, newText } = snippetOf(input);

  return replaced(await ports.repo.read(target, input.path), oldText, newText);
}

async function liveFile(ports: McpPorts, caller: Caller, project: ProjectInfo, kind: AskKind, args: AskArgs): Promise<Landed | null> {
  const answer = await ports.live.ask(project, caller, kind, args);
  if (answer?.error) {
    throw new ToolRefusal(answer.error);
  }

  return answer;
}

async function sessionContent(ports: McpPorts, caller: Caller, project: ProjectInfo, input: FileInput): Promise<string | null> {
  if (input.content !== undefined) {
    return input.content;
  }
  const { oldText, newText } = snippetOf(input);
  const current = await liveFile(ports, caller, project, AskKind.ReadFile, { path: input.path });

  return current && replaced(current.text ?? '', oldText, newText);
}

async function sessionEdit(ports: McpPorts, caller: Caller, project: ProjectInfo, input: FileInput): Promise<Outcome | null> {
  const content = await sessionContent(ports, caller, project, input);
  const landed = content === null ? null : await liveFile(ports, caller, project, AskKind.WriteFile, { path: input.path, content });

  return landed && text(`${input.path} written in the open session on ${LANDED_ON[landed.place.surface]}, live now. It is in the editor's Changes list: Save, Open PR and revert work as usual.`);
}

const PLACE_LINES: Record<Surface, (place: Place, cloud: CloudPort) => string> = {
  [Surface.Relay]: (place, cloud) => `A Live session is already open: ${cloud.liveLink(place.session ?? '')}`,
  [Surface.Cloud]: () => 'A Feega Cloud tab is already open.'
};

const SESSION_OPEN = 'Edits you make with edit_file land there live, and show in its Changes list.';
const HAND_OVER = "Give this link to the user and wait: the Cloud editor starts in the user's browser and the server cannot start it. Until a session is open, read_file and edit_file work on the GitHub branch (commits).";
const CLOUD_OPTIONAL = 'Only needed if the user wants the Cloud editor instead.';

function cloudLine(link: CloudLink, sessionOpen: boolean): string {
  if (!link.ok) {
    return `Feega Cloud is not available: ${link.reason}`;
  }

  return `Feega Cloud link: ${link.url}\n${sessionOpen ? CLOUD_OPTIONAL : HAND_OVER}`;
}

function openText(places: Place[], link: CloudLink, cloud: CloudPort): string {
  const open = places.map((place) => PLACE_LINES[place.surface](place, cloud));

  return [...open, ...(open.length ? [SESSION_OPEN] : []), cloudLine(link, open.length > 0)].join('\n');
}

async function askLive(ports: McpPorts, caller: Caller, ref: string, kind: AskKind): Promise<Answered | null> {
  const project = await projectOf(ports, caller, ref);

  return ports.live.ask(project, caller, kind);
}

const TOOLS: Tool[] = [
  {
    name: 'list_projects',
    title: 'List projects',
    hints: READS_FEEGA,
    description: "List the projects of the caller's Feega teams, with repo, branch and last edit.",
    input: {},
    run: async ({ projects }, { orgIds }) => json(orgIds.length ? await projects.list(orgIds) : [])
  },
  {
    name: 'project_activity',
    title: 'Project activity',
    hints: READS_FEEGA,
    description: 'Who is working on a project right now, and who edited it last.',
    input: { project: projectField },
    run: async (ports, caller, { project }) => {
      const found = await projectOf(ports, caller, project);
      const presence = await ports.projects.presence(found);

      return json({ project: found.name, lastEditedAt: found.lastEditedAt, lastEditedBy: found.lastEditedBy, presence });
    }
  },
  {
    name: 'read_file',
    title: 'Read file',
    hints: READS_GITHUB,
    description: "Read a text file of the project: the working copy of the open Feega session when there is one, otherwise the project's GitHub repo on its branch.",
    input: { project: projectField, path: z.string().describe('Path inside the repo, e.g. src/App.svelte') },
    run: async (ports, caller, input) => {
      const path = pathOf(input.path, Access.Read);
      const found = await projectOf(ports, caller, input.project);
      const live = await liveFile(ports, caller, found, AskKind.ReadFile, { path });
      const content = live ? (live.text ?? '') : await ports.repo.read(targetOf(found, caller), path);

      return text(content.length > MAX_READ_CHARS ? `${content.slice(0, MAX_READ_CHARS)}\n[truncated]` : content);
    }
  },
  {
    name: 'edit_file',
    title: 'Edit file',
    hints: WRITES_GITHUB,
    description: `Change a file of the project. When a Feega session is open (Live link or Cloud tab) the file is written in it and the user sees it live; otherwise it is committed to the project's branch with the message "${COMMIT_PREFIX}<summary>". Pass the whole new content, or old_text and new_text for one exact snippet.`,
    input: {
      project: projectField,
      path: z.string(),
      summary: z.string().describe('One line: what changed and why'),
      content: z.string().optional().describe('The whole new file'),
      old_text: z.string().optional().describe('An exact snippet that appears once in the file'),
      new_text: z.string().optional().describe('What replaces old_text')
    },
    run: async (ports, caller, input) => {
      const path = pathOf(input.path, Access.Write);
      const found = await projectOf(ports, caller, input.project);
      mustEdit(caller, found);
      const file = { ...input, path };
      const inSession = await sessionEdit(ports, caller, found, file);
      if (inSession) {
        return inSession;
      }

      const target = targetOf(found, caller);
      const content = await contentOf(ports, target, file);
      const { commitUrl } = await ports.repo.edit(target, { path: file.path, content, message: `${COMMIT_PREFIX}${input.summary}` });

      return text(`Committed to ${target.repo}@${target.branch}: ${commitUrl}. ${NO_SESSION_FOR_GITHUB}`);
    }
  },
  {
    name: 'open_project',
    title: 'Open project',
    hints: READS_FEEGA,
    description: 'The link that opens a project in Feega Cloud, and the Live link when a session is already open. Give the link to the user: the Cloud editor starts in their browser.',
    input: { project: projectField },
    run: async (ports, caller, { project }) => {
      const found = await projectOf(ports, caller, project);
      const [places, link] = await Promise.all([ports.live.places(found), ports.cloud.link(found, caller)]);

      return text(openText(places, link, ports.cloud));
    }
  },
  {
    name: 'selection',
    title: 'Current selection',
    hints: READS_FEEGA,
    description: 'The element selected right now in an open Feega session of the project (Live link or browser editor): source file and line, element and styles.',
    input: { project: projectField },
    run: async (ports, caller, { project }) => {
      const answer = await askLive(ports, caller, project, AskKind.Selection);

      return text(answer ? (answer.text ?? NO_SELECTION) : NO_SESSION);
    }
  },
  {
    name: 'changes',
    title: 'Session changes',
    hints: READS_FEEGA,
    description: 'The edits made so far in an open Feega session of the project: what changed, where, and by whom. The same rows as the Changes tab of the editor.',
    input: { project: projectField },
    run: async (ports, caller, { project }) => {
      const answer = await askLive(ports, caller, project, AskKind.Changes);

      return text(answer ? (answer.text ?? NO_CHANGES) : NO_SESSION);
    }
  },
  {
    name: 'screenshot',
    title: 'Preview screenshot',
    hints: READS_FEEGA,
    description: 'A screenshot of the preview in an open Feega session of the project.',
    input: { project: projectField },
    run: async (ports, caller, { project }) => {
      const answer = await askLive(ports, caller, project, AskKind.Screenshot);
      if (!answer) {
        return text(NO_SESSION);
      }

      return answer.png ? [{ type: 'image', data: answer.png, mimeType: 'image/png' }] : text(NO_SHOT);
    }
  }
];

const isRefusal = (error: unknown): error is Error => error instanceof ToolRefusal;

export function buildServer(ports: McpPorts, caller: Caller): McpServer {
  const server = new McpServer({ name: 'feega', version: '1.0.0' });

  for (const tool of [...TOOLS, ...AGENT_TOOLS]) {
    server.registerTool(tool.name, { title: tool.title, description: tool.description, inputSchema: tool.input, annotations: { title: tool.title, ...tool.hints } }, async (input: unknown) => {
      try {
        return { content: await tool.run(ports, caller, input) };
      } catch (error) {
        if (!isRefusal(error)) {
          throw error;
        }

        return { isError: true, content: text(error.message) };
      }
    });
  }

  return server;
}
