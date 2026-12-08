import { applyEdits, type Edit, type Refusal } from './apply';
import type { Source } from './match';

export interface RepoPort {
  head(): Promise<string>;
  files(): Promise<Source[]>;
  commit(files: Source[], message: string, parent: string): Promise<string>;
}

export type Snapshot = { head: string; files: Source[] };

export type Committed = { ok: true; sha: string; changed: string[] } | { ok: false; refusal: Refusal; edit: Edit };

export const COMMIT_TRAILER = 'Edited-with: Feega site extension';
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

const messageOf = (edits: Edit[], editor?: Editor) => [SUBJECT, '', ...edits.map(({ file, before, after }) => `- ${file}: "${before}" -> "${after}"`), '', COMMIT_TRAILER, ...editorLine(editor)].join('\n');

export async function commitEdits(port: RepoPort, edits: Edit[], editor?: Editor): Promise<Committed> {
  const { head, files } = await snapshotOf(port);
  const applied = applyEdits(files, edits);
  if (!applied.ok) {
    return applied;
  }
  const sha = await port.commit(applied.files, messageOf(edits, editor), head);

  return { ok: true, sha, changed: applied.files.map(({ path }) => path) };
}
