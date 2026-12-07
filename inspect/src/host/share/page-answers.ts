import { listening } from '../dev-server';
import { firstReply } from '../first-reply';

const TIMEOUT_MS = 1500;
const HTTP_NOT_FOUND = 404;
const HTTP_ERROR_MIN = 400;
const HTTP_SERVER_ERROR_MIN = 500;

export enum AppState {
  Loads = 'loads',
  Rejects = 'rejects',
  Crashes = 'crashes',
  Warming = 'warming',
  Silent = 'silent',
  NoIndex = 'no-index'
}

export const SHARES_WHEN: Record<AppState, boolean> = {
  [AppState.Loads]: true,
  [AppState.Crashes]: true,
  [AppState.Warming]: true,
  [AppState.NoIndex]: true,
  [AppState.Rejects]: false,
  [AppState.Silent]: false
};

export async function appStateOf(url: string, timeoutMs = TIMEOUT_MS): Promise<AppState> {
  const reply = await firstReply(url, timeoutMs);
  if (!reply) {
    return (await listening(Number(new URL(url).port))) ? AppState.Warming : AppState.Silent;
  }
  if (reply.status >= HTTP_SERVER_ERROR_MIN) {
    return AppState.Crashes;
  }

  if (reply.status === HTTP_NOT_FOUND) {
    return AppState.NoIndex;
  }

  return reply.status >= HTTP_ERROR_MIN ? AppState.Rejects : AppState.Loads;
}
