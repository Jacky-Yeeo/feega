import { AGENT_RULES, AskKind, MAX_FILE_CHARS, NO_ANSWER, UNKNOWN_QUESTION, Viewport, answeredOf, questionOf, type Answered, type AskArgs } from '../../../../packages/share-protocol/src/ask';
import type { ChangeRow } from '../../messages';
import type { PageRoute } from '../page-route';
import type { Reply } from './agent-log';

export type SearchHit = { path: string; line: number; text: string };

export type AgentPort = {
  paused: () => boolean;
  run: (kind: AskKind, args: AskArgs | undefined, work: () => Promise<Reply>) => Promise<Reply>;
  say: (args: AskArgs) => string | null;
};

export type Rendered = { png: string } | { error: string };

export type HostFacts = {
  root: string;
  selection: () => string | null;
  changes: () => ChangeRow[];
  screenshot: () => Promise<string | null>;
  render: (route: string, viewport: Viewport) => Promise<Rendered>;
  view: () => Promise<string | null>;
  pages: () => Promise<PageRoute[]>;
  read: (path: string) => Promise<string | null>;
  write: (path: string, content: string) => Promise<number | null>;
  files: (folder: string) => Promise<string[]>;
  search: (query: string, folder: string) => Promise<SearchHit[]>;
  undo: (change: number) => Promise<void>;
  status: () => Record<string, unknown>;
  agent: AgentPort;
};

export type HostAnswers = (kind: AskKind, args?: AskArgs) => Promise<Answered>;

type Reads = Map<string, string>;

type Answer = { reply: (facts: HostFacts, args: AskArgs, reads: Reads) => Promise<Reply>; scrubsRoot: boolean };

const ROOT_MARK = '.';
const WRITTEN = 'written';
const UNDONE = 'undone';
const SHOWN = 'shown';
const NO_FILES = 'No files.';
const NO_MATCHES = 'No matches.';
const NO_PAGES = 'No pages found.';
const EXAMPLES_SHOWN = 5;
const CONTEXT_ROUTES_SHOWN = 100;
const PNG_TOO_LARGE = 'The screenshot is too large to send. Try the mobile viewport.';
const MAX_LISTED = 500;
const PAUSED = 'Paused by the user. Tell them to resume the agent in the Feega editor, then try again.';
const INVALID_QUESTION = 'The question needs a path inside the project, and the whole new file to write.';

const refused = (error: string): Answered => ({ text: null, png: null, error });

const changedSinceRead = (path: string): string => `${path} changed since you read it. Read it again, then redo the edit.`;

const listed = (files: string[]): string => (files.length > MAX_LISTED ? [...files.slice(0, MAX_LISTED), `... and ${files.length - MAX_LISTED} more`] : files).join('\n');

const exampleLine = ({ route, sourced }: PageRoute): string => (sourced?.length ? `${route}  e.g. ${sourced.slice(0, EXAMPLES_SHOWN).join(', ')}` : route);

const ANSWERS: Record<AskKind, Answer> = {
  [AskKind.Selection]: { scrubsRoot: true, reply: async (facts) => ({ text: facts.selection(), png: null }) },
  [AskKind.Changes]: {
    scrubsRoot: true,
    reply: async (facts) => {
      const rows = facts.changes();

      return { text: rows.length ? JSON.stringify(rows) : null, png: null };
    }
  },
  [AskKind.Screenshot]: { scrubsRoot: true, reply: async (facts) => ({ text: null, png: await facts.screenshot() }) },
  [AskKind.ReadFile]: {
    scrubsRoot: false,
    reply: async (facts, { path }, reads) => {
      const content = await facts.read(path);
      if (content === null) {
        return refused(`${path} does not exist in the open session.`);
      }
      if (content.length > MAX_FILE_CHARS) {
        return refused(`${path} is too large to send.`);
      }

      reads.set(path, content);

      return { text: content, png: null };
    }
  },
  [AskKind.WriteFile]: {
    scrubsRoot: false,
    reply: async (facts, { path, content }, reads) => {
      const base = reads.get(path);
      if (base !== undefined && (await facts.read(path)) !== base) {
        return refused(changedSinceRead(path));
      }

      const change = await facts.write(path, content ?? '');
      reads.delete(path);

      return change === null ? { text: WRITTEN, png: null } : { text: `${WRITTEN}, step ${change}`, png: null, change };
    }
  },
  [AskKind.Status]: { scrubsRoot: true, reply: async (facts) => ({ text: JSON.stringify(facts.status()), png: null }) },
  [AskKind.ListFiles]: {
    scrubsRoot: false,
    reply: async (facts, { path }) => {
      const files = await facts.files(path);

      return { text: files.length ? listed(files) : NO_FILES, png: null };
    }
  },
  [AskKind.SearchFiles]: {
    scrubsRoot: false,
    reply: async (facts, { path, query }) => {
      const hits = await facts.search(query ?? '', path);

      return { text: hits.length ? hits.map((hit) => `${hit.path}:${hit.line}: ${hit.text}`).join('\n') : NO_MATCHES, png: null };
    }
  },
  [AskKind.Undo]: {
    scrubsRoot: false,
    reply: async (facts, { id }) => {
      await facts.undo(id ?? -1);

      return { text: UNDONE, png: null };
    }
  },
  [AskKind.Render]: {
    scrubsRoot: true,
    reply: async (facts, { route, viewport }) => {
      const rendered = await facts.render(route ?? '/', viewport ?? Viewport.Desktop);
      if ('error' in rendered) {
        return refused(rendered.error);
      }

      return rendered.png.length > (AGENT_RULES[AskKind.Render].pngMaxChars ?? 0) ? refused(PNG_TOO_LARGE) : { text: null, png: rendered.png };
    }
  },
  [AskKind.Context]: {
    scrubsRoot: true,
    reply: async (facts) => {
      const [view, pages] = await Promise.all([facts.view(), facts.pages()]);
      const context = { editors: view === null ? [] : [view.split('\n')], selection: facts.selection(), devServer: facts.status().devServer, routes: pages.slice(0, CONTEXT_ROUTES_SHOWN).map(({ route }) => route) };

      return { text: JSON.stringify(context), png: null };
    }
  },
  [AskKind.Routes]: {
    scrubsRoot: false,
    reply: async (facts) => {
      const pages = await facts.pages();

      return { text: pages.length ? pages.map(exampleLine).join('\n') : NO_PAGES, png: null };
    }
  },
  [AskKind.Say]: {
    scrubsRoot: false,
    reply: async (facts, args) => {
      const refusal = facts.agent.say(args);

      return refusal === null ? { text: SHOWN, png: null } : refused(refusal);
    }
  }
};

const withoutRoot = (text: string | null, root: string): string | null => {
  const bare = root.replace(/[\\/]+$/, '');

  return text === null || bare === '' ? text : text.split(`${bare}/`).join('').split(`${bare}\\`).join('').split(bare).join(ROOT_MARK);
};

export function hostAnswers(facts: HostFacts): HostAnswers {
  const reads: Reads = new Map();

  return async (kind, args) => {
    if (!Object.hasOwn(AGENT_RULES, kind)) {
      return refused(UNKNOWN_QUESTION);
    }
    if (facts.agent.paused()) {
      return refused(PAUSED);
    }

    const question = questionOf(kind, args);
    if (!question.ok) {
      return refused(INVALID_QUESTION);
    }

    const { reply, scrubsRoot } = ANSWERS[kind];

    try {
      const { text, png, error } = answeredOf(await facts.agent.run(kind, question.args, () => reply(facts, question.args as AskArgs, reads)));
      const answered = { text: scrubsRoot ? withoutRoot(text, facts.root) : text, png };

      return error === undefined ? answered : { ...answered, error };
    } catch (failure) {
      return scrubsRoot ? NO_ANSWER : refused((failure as Error).message);
    }
  };
}
