import { THANKS_PATH } from '../download/path';

export const DISMISSED_KEY = 'feega:ask-ai:dismissed';

const DISMISSED_VALUE = '1';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isDismissed(storage: ReadableStorage | null): boolean {
  try {
    return storage?.getItem(DISMISSED_KEY) === DISMISSED_VALUE;
  } catch {
    return false;
  }
}

export function dismiss(storage: WritableStorage | null): void {
  try {
    storage?.setItem(DISMISSED_KEY, DISMISSED_VALUE);
  } catch {
    return;
  }
}

export function inFrame(win: { self: unknown; top: unknown }): boolean {
  try {
    return win.self !== win.top;
  } catch {
    return true;
  }
}

export const HIDES_ASK_AI = 'data-hides-ask-ai';

type Marked = Pick<Document, 'querySelectorAll'>;
type Entry = { target: unknown; isIntersecting: boolean };
type Observer = { observe(el: Element): void; disconnect(): void };
type ObserverClass = new (callback: (entries: Entry[]) => void) => Observer;

export function whileCovering(doc: Marked, Observe: ObserverClass, onChange: (covering: boolean) => void): () => void {
  const onScreen = new Set<unknown>();
  const observer = new Observe((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        onScreen.add(entry.target);
      } else {
        onScreen.delete(entry.target);
      }
    }
    onChange(onScreen.size > 0);
  });

  doc.querySelectorAll(`[${HIDES_ASK_AI}]`).forEach((el) => observer.observe(el));

  return () => observer.disconnect();
}

const ASK_AI_HIDDEN_PATHS: readonly string[] = [THANKS_PATH];

export const showsAskAi = (path: string): boolean => !ASK_AI_HIDDEN_PATHS.includes(path);
