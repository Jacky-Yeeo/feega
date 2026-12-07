import { Access, guardedPath } from './file-path';

export enum AskKind {
  Selection = 'selection',
  Changes = 'changes',
  Screenshot = 'screenshot',
  ReadFile = 'read_file',
  WriteFile = 'write_file',
  Status = 'status',
  ListFiles = 'list_files',
  SearchFiles = 'search_files',
  Undo = 'undo',
  Say = 'say',
  Render = 'render',
  Context = 'context',
  Routes = 'routes'
}

export enum Viewport {
  Desktop = 'desktop',
  Mobile = 'mobile'
}

export enum SayKind {
  Note = 'note',
  Question = 'question',
  Done = 'done'
}

export type Answered = { text: string | null; png: string | null; error?: string };

export const ROOT_PATH = '';

export type AskArgs = { path: string; content?: string; summary?: string; query?: string; id?: number; text?: string; say?: SayKind; route?: string; viewport?: Viewport };

export const ASK_PATH = '/ask';
export const MAX_PNG_CHARS = 1_500_000;
export const MAX_FILE_CHARS = 1_000_000;
export const SAY_MAX_CHARS = 1000;
export const SUMMARY_MAX_CHARS = 200;
export const QUERY_MAX_CHARS = 200;
export const ROUTE_MAX_CHARS = 300;
export const HOME_ROUTE = '/';
export const ASK_KINDS: readonly string[] = Object.values(AskKind);
export const NO_ANSWER: Answered = { text: null, png: null };

export const isAskKind = (value: unknown): value is AskKind => typeof value === 'string' && ASK_KINDS.includes(value);

export function answeredOf(value: unknown): Answered {
  const given = value as Partial<Record<keyof Answered, unknown>> | null;
  const text = typeof given?.text === 'string' ? given.text : null;
  const png = typeof given?.png === 'string' && given.png.length <= MAX_PNG_CHARS ? given.png : null;
  const error = typeof given?.error === 'string' ? given.error : null;

  return error === null ? { text, png } : { text, png, error };
}

export function argsOf(value: unknown, access: Access): AskArgs | null {
  const given = value as { path?: unknown; content?: unknown; summary?: unknown } | null;
  const path = guardedPath(given?.path, access);
  const content = given?.content;
  const summary = typeof given?.summary === 'string' && given.summary.trim() !== '' ? given.summary.trim().slice(0, SUMMARY_MAX_CHARS) : undefined;
  if (!path.ok || (content !== undefined && (typeof content !== 'string' || content.length > MAX_FILE_CHARS))) {
    return null;
  }

  return { path: path.path, ...(content !== undefined && { content }), ...(summary && { summary }) };
}

export enum Level {
  Read = 'read',
  Write = 'write',
  Execute = 'execute',
  Admin = 'admin'
}

export enum Needs {
  Nothing,
  Path,
  PathAndContent,
  FolderOrRoot,
  Query,
  StepId,
  Message,
  Page
}

export type AgentRule = { level: Level; args: Needs; timeoutMs: number; journaled: boolean; pngMaxChars?: number };

const SHORT_ASK_MS = 10_000;
const FILE_ASK_MS = 20_000;
const LONG_ASK_MS = 30_000;
const RENDER_ASK_MS = 60_000;
const LEVELS: readonly string[] = [Level.Read, Level.Write, Level.Execute, Level.Admin];

export const UNKNOWN_QUESTION = 'unknown question';

export const AGENT_RULES: Record<AskKind, AgentRule> = {
  [AskKind.Selection]: { level: Level.Read, args: Needs.Nothing, timeoutMs: SHORT_ASK_MS, journaled: false },
  [AskKind.Changes]: { level: Level.Read, args: Needs.Nothing, timeoutMs: SHORT_ASK_MS, journaled: false },
  [AskKind.Screenshot]: { level: Level.Read, args: Needs.Nothing, timeoutMs: LONG_ASK_MS, journaled: false, pngMaxChars: MAX_PNG_CHARS },
  [AskKind.ReadFile]: { level: Level.Read, args: Needs.Path, timeoutMs: FILE_ASK_MS, journaled: false },
  [AskKind.WriteFile]: { level: Level.Write, args: Needs.PathAndContent, timeoutMs: LONG_ASK_MS, journaled: true },
  [AskKind.Status]: { level: Level.Read, args: Needs.Nothing, timeoutMs: SHORT_ASK_MS, journaled: false },
  [AskKind.ListFiles]: { level: Level.Read, args: Needs.FolderOrRoot, timeoutMs: FILE_ASK_MS, journaled: false },
  [AskKind.SearchFiles]: { level: Level.Read, args: Needs.Query, timeoutMs: LONG_ASK_MS, journaled: false },
  [AskKind.Undo]: { level: Level.Write, args: Needs.StepId, timeoutMs: LONG_ASK_MS, journaled: false },
  [AskKind.Say]: { level: Level.Write, args: Needs.Message, timeoutMs: SHORT_ASK_MS, journaled: false },
  [AskKind.Render]: { level: Level.Read, args: Needs.Page, timeoutMs: RENDER_ASK_MS, journaled: false, pngMaxChars: MAX_PNG_CHARS },
  [AskKind.Context]: { level: Level.Read, args: Needs.Nothing, timeoutMs: SHORT_ASK_MS, journaled: false },
  [AskKind.Routes]: { level: Level.Read, args: Needs.Nothing, timeoutMs: FILE_ASK_MS, journaled: false }
};

export const LONGEST_ASK_MS = Math.max(...Object.values(AGENT_RULES).map((rule) => rule.timeoutMs));

export const AGENT_PRESENT_MS = 5 * 60 * 1000;

export const isLevel = (value: unknown): value is Level => typeof value === 'string' && LEVELS.includes(value);

export const levelAllows = (granted: Level, required: Level): boolean => LEVELS.indexOf(granted) >= LEVELS.indexOf(required);

export type Question = { ok: true; args?: AskArgs } | { ok: false };

type Given = { path?: unknown; query?: unknown; id?: unknown; text?: unknown; say?: unknown; route?: unknown; viewport?: unknown };

const SAY_KINDS: readonly string[] = Object.values(SayKind);

const folderOf = (given: Given): AskArgs | null => {
  if (given.path === undefined || given.path === ROOT_PATH) {
    return { path: ROOT_PATH };
  }
  const path = guardedPath(given.path, Access.Read);

  return path.ok ? { path: path.path } : null;
};

const queryOf = (given: Given): AskArgs | null => {
  const folder = folderOf(given);
  const query = typeof given.query === 'string' ? given.query : '';

  return folder && query !== '' && query.length <= QUERY_MAX_CHARS ? { ...folder, query } : null;
};

const stepOf = (given: Given): AskArgs | null => (Number.isInteger(given.id) && (given.id as number) >= 0 ? { path: ROOT_PATH, id: given.id as number } : null);

const messageOf = (given: Given): AskArgs | null => {
  const text = typeof given.text === 'string' ? given.text.trim() : '';
  const say = typeof given.say === 'string' && SAY_KINDS.includes(given.say) ? (given.say as SayKind) : null;

  return text !== '' && text.length <= SAY_MAX_CHARS && say ? { path: ROOT_PATH, text, say } : null;
};

const ROUTE_SHAPE = /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#[\]]*$/;

const VIEWPORTS: readonly string[] = Object.values(Viewport);

const pageOf = (given: Given): AskArgs | null => {
  const route = given.route === undefined ? HOME_ROUTE : given.route;
  const viewport = given.viewport === undefined ? Viewport.Desktop : given.viewport;
  const valid = typeof route === 'string' && route.length <= ROUTE_MAX_CHARS && ROUTE_SHAPE.test(route) && typeof viewport === 'string' && VIEWPORTS.includes(viewport);

  return valid ? { path: ROOT_PATH, route, viewport: viewport as Viewport } : null;
};

const EXTRA_ARGS: Partial<Record<Needs, (given: Given) => AskArgs | null>> = {
  [Needs.FolderOrRoot]: folderOf,
  [Needs.Query]: queryOf,
  [Needs.StepId]: stepOf,
  [Needs.Message]: messageOf,
  [Needs.Page]: pageOf
};

export function questionOf(kind: AskKind, body: unknown): Question {
  const needs = AGENT_RULES[kind].args;
  if (needs === Needs.Nothing) {
    return { ok: true };
  }

  const extra = EXTRA_ARGS[needs];
  if (extra) {
    const args = extra((body ?? {}) as Given);

    return args ? { ok: true, args } : { ok: false };
  }

  const args = argsOf(body, needs === Needs.PathAndContent ? Access.Write : Access.Read);
  const complete = args !== null && (needs === Needs.Path || args.content !== undefined);

  return complete ? { ok: true, args } : { ok: false };
}
