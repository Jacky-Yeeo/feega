export const TOUR_PATH = '/welcome';
export const REPLAY_PARAM = 'replay';
export const TOUR_REPLAY_PATH = `${TOUR_PATH}?${REPLAY_PARAM}=1`;

export enum TourMode {
  First = 'first',
  Replay = 'replay'
}

export function tourModeOf(url: URL): TourMode {
  return url.searchParams.has(REPLAY_PARAM) ? TourMode.Replay : TourMode.First;
}

export enum TourStatus {
  Completed = 'completed',
  Dismissed = 'dismissed'
}

export enum TourStep {
  What = 'what',
  Live = 'live',
  Relay = 'relay',
  Get = 'get',
  Support = 'support'
}

export const TOUR_STEPS: readonly TourStep[] = [TourStep.What, TourStep.Live, TourStep.Relay, TourStep.Get, TourStep.Support];

export function isTourStatus(value: unknown): value is TourStatus {
  return value === TourStatus.Completed || value === TourStatus.Dismissed;
}

export const STEP_TEXT: Record<TourStep, { title: string; body: string }> = {
  [TourStep.What]: { title: 'tour.what.title', body: 'tour.what.body' },
  [TourStep.Live]: { title: 'tour.live.title', body: 'tour.live.body' },
  [TourStep.Relay]: { title: 'tour.relay.title', body: 'tour.relay.body' },
  [TourStep.Get]: { title: 'tour.get.title', body: 'tour.get.body' },
  [TourStep.Support]: { title: 'tour.support.title', body: 'tour.support.body' }
};
