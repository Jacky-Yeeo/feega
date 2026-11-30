const SEEN_KEY = 'feegaInspect.firstRunSeen';

export const FIRST_RUN_TEXT = 'Feega is ready. Open your app to start editing.';
export const OPEN_APP = 'Open this app';
export const LATER = 'Later';

export enum FirstRun {
  Show = 'show',
  Skip = 'skip'
}

export type FirstRunHost = {
  store: { get: (key: string) => unknown; update: (key: string, value: unknown) => PromiseLike<unknown> };
  hasPackageJson: () => Promise<boolean>;
};

export async function firstRun(host: FirstRunHost): Promise<FirstRun> {
  if (host.store.get(SEEN_KEY)) {
    return FirstRun.Skip;
  }
  if (!(await host.hasPackageJson())) {
    return FirstRun.Skip;
  }

  await host.store.update(SEEN_KEY, true);

  return FirstRun.Show;
}
