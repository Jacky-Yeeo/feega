const COMPLETE = 'complete';
const LOAD_TIMEOUT_MS = 15000;

export type Target = { id: number; url: string };

export async function targetTab(wanted: string | null): Promise<Target> {
  const tab = wanted ? await chrome.tabs.get(Number(wanted)) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

  return { id: tab.id, url: tab.url ?? '' };
}

export const inject = (tabId: number) => chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });

function loaded(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => (chrome.tabs.onUpdated.removeListener(listener), resolve());
    const listener = (id: number, change: { status?: string }) => id === tabId && change.status === COMPLETE && done();
    chrome.tabs.onUpdated.addListener(listener);
    setTimeout(done, LOAD_TIMEOUT_MS);
  });
}

export async function goTo(tabId: number, url: string): Promise<void> {
  const settled = loaded(tabId);
  await chrome.tabs.update(tabId, { url });
  await settled;
  await inject(tabId);
}

type Change = { status?: string; url?: string };

export function followTab(tabId: number, origin: string, current: () => string, moved: (route: string) => void): () => void {
  const listener = (id: number, change: Change, tab: { url?: string }) => {
    if (id !== tabId || (!change.url && change.status !== COMPLETE) || !tab.url) {
      return;
    }
    const url = new URL(tab.url);
    if (url.origin === origin && url.pathname !== current()) {
      moved(url.pathname);
    }
  };
  chrome.tabs.onUpdated.addListener(listener);

  return () => chrome.tabs.onUpdated.removeListener(listener);
}
