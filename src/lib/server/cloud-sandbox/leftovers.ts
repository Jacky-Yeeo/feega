import { HOUR_MS, SNAPSHOT_GRACE_MS } from './limits';
import type { ProviderSandbox, ProviderSnapshot } from './provider';

export const FEEGA_APP = 'feega-sandbox';

export const TEST_APPS: ReadonlySet<string> = new Set(['feega-parity', 'feega-sweep', 'feega-devtry', 'feega-devtry2', 'feega-e2e']);

export const LEFTOVER_GRACE_MS = HOUR_MS;

export enum Leftover {
  Test = 'test run leftover',
  Foreign = 'not tagged as a Feega sandbox'
}

type Aged = { nowMs: number };

const RULES: { when: (box: ProviderSandbox) => boolean; leftover: Leftover }[] = [
  { when: (box) => TEST_APPS.has(box.tags.app), leftover: Leftover.Test },
  { when: (box) => box.tags.app !== FEEGA_APP, leftover: Leftover.Foreign }
];

export function leftoverOf(box: ProviderSandbox, { nowMs }: Aged): Leftover | null {
  if (nowMs - box.createdAtMs < LEFTOVER_GRACE_MS) {
    return null;
  }

  return RULES.find((rule) => rule.when(box))?.leftover ?? null;
}

export function staleSnapshot(snapshot: ProviderSnapshot, { nowMs, baseId }: Aged & { baseId: string | null }): boolean {
  return snapshot.id !== baseId && nowMs - snapshot.createdAtMs >= SNAPSHOT_GRACE_MS;
}
