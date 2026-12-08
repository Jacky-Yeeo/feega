import { fetchLive, HostPolicy, type Fetch } from './live-page';

export enum SiteState {
  Ready = 'ready',
  Waiting = 'waiting',
  Unreachable = 'unreachable'
}

export type SiteStatus = { state: SiteState; snippet: boolean; framing: boolean };

const SCRIPT_NAME = 'feega-site.js';
const HOME = '/';
const BLOCKING_FRAME_OPTIONS = /deny|sameorigin|allow-from/i;

function ancestorsOf(policy: string): string | null {
  const directive = policy.split(';').map((part) => part.trim()).find((part) => part.toLowerCase().startsWith('frame-ancestors'));

  return directive ? directive.slice('frame-ancestors'.length).trim() : null;
}

function allowsFraming(headers: Headers | null, feega: string): boolean {
  if (!headers) {
    return true;
  }
  const ancestors = ancestorsOf(headers.get('content-security-policy') ?? '');
  if (ancestors !== null) {
    return ancestors.split(/\s+/).some((source) => source === '*' || source === feega);
  }

  return !BLOCKING_FRAME_OPTIONS.test(headers.get('x-frame-options') ?? '');
}

export async function checkSite(origin: string, feega: string, policy: HostPolicy, send: Fetch = fetch): Promise<SiteStatus> {
  let last: Headers | null = null;
  const watching: Fetch = async (url, init) => {
    const response = await send(url, init);
    last = response.headers;

    return response;
  };
  const live = await fetchLive(origin, HOME, policy, watching);
  if (!live.ok) {
    return { state: SiteState.Unreachable, snippet: false, framing: false };
  }
  const snippet = live.html.includes(SCRIPT_NAME);
  const framing = allowsFraming(last, feega);

  return { state: snippet && framing ? SiteState.Ready : SiteState.Waiting, snippet, framing };
}
