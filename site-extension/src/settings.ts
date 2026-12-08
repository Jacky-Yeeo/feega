export type Settings = { target: string; key: string };

export const DEFAULT_TARGET = 'https://oh.feega.app';
const STORAGE_KEY = 'feega-site-editor';

export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] ?? {};

  return { target: stored.target ?? DEFAULT_TARGET, key: stored.key ?? '' };
}

export const saveSettings = (settings: Settings): Promise<void> => chrome.storage.local.set({ [STORAGE_KEY]: settings });
