import { PAGE_LOADING } from '../../../packages/share-protocol/src/loading';
import { StartCause } from '../host/start-cause';

export enum Preview {
  Loading = 'loading',
  Ready = 'ready',
  NoBridge = 'no-bridge',
  PageNotLoaded = 'page-not-loaded'
}

export type PreviewFacts = { bridged: boolean; pageLoaded: boolean; graceOver: boolean; stalled: boolean };

export const BRIDGE_GRACE_MS = 4000;
export const PREVIEW_STALL_MS = 30000;

export function previewOf(facts: PreviewFacts): Preview {
  if (facts.bridged) {
    return Preview.Ready;
  }
  if (facts.stalled && !facts.pageLoaded) {
    return Preview.PageNotLoaded;
  }
  return facts.pageLoaded && facts.graceOver ? Preview.NoBridge : Preview.Loading;
}

const EMPTY_TEXT: Record<Preview, string> = {
  [Preview.Loading]: 'Waiting for the page to load…',
  [Preview.PageNotLoaded]: 'The page did not load. Check that the dev server answers in your browser, then reload the preview.',
  [Preview.Ready]: 'Click anything in the page to edit it',
  [Preview.NoBridge]: 'The page has no Feega source map: element picking needs the feega-source-map plugin.'
};

const STALL_CAUSES: Partial<Record<Preview, StartCause>> = {
  [Preview.PageNotLoaded]: StartCause.PageNotLoaded,
  [Preview.NoBridge]: StartCause.NoBridge
};

export const stallCause = (preview: Preview): StartCause | null => STALL_CAUSES[preview] ?? null;

export const emptyText = (preview: Preview): string => EMPTY_TEXT[preview];

export const loadedPage = (notice: unknown): boolean => notice !== PAGE_LOADING;
