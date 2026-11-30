import { describe, expect, it } from 'vitest';
import { FirstRun, firstRun, type FirstRunHost } from './first-run';

const hostOf = (hasPackageJson: boolean): FirstRunHost & { flag: () => unknown } => {
  let flag: unknown;
  return {
    flag: () => flag,
    store: { get: () => flag, update: async (_key, value) => void (flag = value) },
    hasPackageJson: async () => hasPackageJson
  };
};

describe('first-run notice', () => {
  it('shows once, then never again', async () => {
    const host = hostOf(true);

    expect(await firstRun(host)).toBe(FirstRun.Show);
    expect(await firstRun(host)).toBe(FirstRun.Skip);
  });

  it('is not shown without a package.json, and waits for a project that has one', async () => {
    const host = hostOf(false);

    expect(await firstRun(host)).toBe(FirstRun.Skip);
    expect(host.flag()).toBeUndefined();
  });
});
