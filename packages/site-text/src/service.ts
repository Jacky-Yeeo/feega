import { applyEdits, type Edit, type Refusal } from './apply';
import type { Source } from './match';

export interface RepoPort {
  head(): Promise<string>;
  files(): Promise<Source[]>;
  commit(files: Source[], message: string, parent: string): Promise<string>;
}

export type Snapshot = { head: string; files: Source[] };

export type Committed = { ok: true; sha: string; changed: string[] } | { ok: false; refusal: Refusal; edit: Edit };

export enum Surface {
  Studio = 'studio',
  Chrome = 'chrome-extension',
  Editor = 'editor'
}

const SURFACE_NAME: Record<Surface, string> = {
  [Surface.Studio]: 'Feega Studio',
  [Surface.Chrome]: 'Feega Chrome extension',
  [Surface.Editor]: 'Feega editor'
};

export const surfaceOf = (value: unknown): Surface => Object.values(Surface).find((surface) => surface === value) ?? Surface.Studio;

export const trailerOf = (surface: Surface): string => `Edited-with: ${SURFACE_NAME[surface]}`;

const SUBJECT = 'Edit site text';

export async function snapshotOf(port: RepoPort): Promise<Snapshot> {
  const head = await port.head();

  return { head, files: await port.files() };
}

export type Editor = { name: string; email: string };

const EDITOR_TRAILER = 'Feega-Editor';
const MAX_IDENTITY = 100;
const plain = (text: string) => text.replace(/[\r\n<>]+/g, ' ').trim().slice(0, MAX_IDENTITY);

const editorLine = (editor?: Editor) => (editor ? [`${EDITOR_TRAILER}: ${plain(editor.name)} <${plain(editor.email)}>`] : []);

const messageOf = (edits: Edit[], surface: Surface, editor?: Editor) => [SUBJECT, '', ...edits.map(({ file, before, after }) => `- ${file}: "${before}" -> "${after}"`), '', trailerOf(surface), ...editorLine(editor)].join('\n');

export async function commitEdits(port: RepoPort, edits: Edit[], editor?: Editor, surface: Surface = Surface.Studio): Promise<Committed> {
  const { head, files } = await snapshotOf(port);
  const applied = applyEdits(files, edits);
  if (!applied.ok) {
    return applied;
  }
  const sha = await port.commit(applied.files, messageOf(edits, surface, editor), head);

  return { ok: true, sha, changed: applied.files.map(({ path }) => path) };
}
