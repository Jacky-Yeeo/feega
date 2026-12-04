import type { ReadFile } from './files';
import { offsetOf, openTagEnd } from './class-patch';
import { stylesOf, walkKeyframes, maskComments } from './motion-css';
import type { MotionPlanned } from './motion-edit';
import { TAILWIND_SIGNS } from './motion-scan';
import { animateClass, tagsOf } from './motion-tailwind';

export type AddEdit = { file: string; line: number; col: number; sheet: string };

const DEFAULT_ANIMATION = { name: 'fade-in', timing: { duration: 300, delay: 0, easing: 'ease-out' }, iterations: '1' };
const DEFAULT_KEYFRAMES = '@keyframes fade-in {\n  from { opacity: 0; }\n  to { opacity: 1; }\n}\n';
const CLASS_WORD = /\s(?:class|className)\s*=/;
const JSX_FILES = /\.(?:tsx|jsx)$/;
const TAG_NAME = /^<[a-zA-Z][\w.-]*/;

const refuse = (reason: string): MotionPlanned => ({ ok: false, reason });

export const sheetOf = (files: Record<string, string>): string | null => Object.entries(files).find(([path, text]) => path.endsWith('.css') && TAILWIND_SIGNS.test(text))?.[0] ?? null;

const declares = (sheet: string, name: string) =>
  stylesOf('sheet.css', sheet).some((s) => {
    let found = false;
    walkKeyframes(maskComments(s.text), (_block, n) => (found ||= n === name));

    return found;
  });

function classed(text: string, at: number, token: string, file: string): string | null {
  const tag = tagsOf(text).find((t) => t.start === at);
  if (tag) {
    return text.slice(0, tag.classStart) + `${tag.classes} ${token}`.trim() + text.slice(tag.classStart + tag.classes.length);
  }

  const open = text.slice(at, openTagEnd(text, at) + 1);
  const name = TAG_NAME.exec(open);
  if (!name || CLASS_WORD.test(open)) {
    return null;
  }
  const attr = JSX_FILES.test(file) ? 'className' : 'class';
  const end = at + name[0].length;

  return `${text.slice(0, end)} ${attr}="${token}"${text.slice(end)}`;
}

export async function planAdd(read: ReadFile, edit: AddEdit): Promise<MotionPlanned> {
  const text = await read(edit.file);
  const sheet = await read(edit.sheet);
  if (text === null || sheet === null) {
    return refuse(`${text === null ? edit.file : edit.sheet}: cannot read the file`);
  }

  const at = offsetOf(text, edit);
  const after = at < 0 || text[at] !== '<' ? null : classed(text, at, animateClass(DEFAULT_ANIMATION), edit.file);
  if (after === null) {
    return refuse(`${edit.file}:${edit.line}: the element is not where the page says, or its class is not plain text`);
  }

  const changes = [{ path: edit.file, before: text, after }];
  if (declares(sheet, DEFAULT_ANIMATION.name)) {
    return { ok: true, changes };
  }

  return { ok: true, changes: [...changes, { path: edit.sheet, before: sheet, after: `${sheet}${sheet.endsWith('\n') ? '' : '\n'}\n${DEFAULT_KEYFRAMES}` }] };
}
