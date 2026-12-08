import type { AppChoice } from '../../../../packages/share-protocol/src/apps';
import { AskKind } from '../../../../packages/share-protocol/src/ask';
import { Phase, ToolRefusal, type Caller, type Clock, type LivePort, type ProjectInfo, type SandboxPort } from './ports';
import { UPDATE_HOST } from './relay-ask';

export const POLL_MS = 1500;
export const WAKE_CAP_MS = 90_000;

export type Woke = { ready: boolean; waitedMs: number; paused: string | null; appDown: string | null; apps: AppChoice[] };

type Deps = { sandbox: SandboxPort; live: LivePort; clock: Clock };

const FAILED = (failure: string | null) => `The sandbox failed to start${failure ? `: ${failure}` : ''}. Open the project in Feega Cloud to see why.`;

async function hostAnswers(live: LivePort, project: ProjectInfo, caller: Caller): Promise<boolean> {
  try {
    return (await live.ask(project, caller, AskKind.Status)) !== null;
  } catch (failure) {
    if (failure instanceof ToolRefusal && failure.message.includes(UPDATE_HOST)) {
      throw failure;
    }

    return false;
  }
}

export async function wake({ sandbox, live, clock }: Deps, project: ProjectInfo, caller: Caller, app?: string): Promise<Woke> {
  const startedAt = clock.now();
  let paused: string | null = null;
  let opened = false;
  let switched = app === undefined;

  for (;;) {
    const waitedMs = clock.now() - startedAt;
    const view = await sandbox.status(project);

    if (view.phase === Phase.Failed) {
      throw new ToolRefusal(FAILED(view.failure));
    }
    if (view.phase === Phase.Awake && !switched) {
      const choosing = await sandbox.chooseApp(project, caller, app!);
      if (!choosing.ok) {
        throw new ToolRefusal(choosing.reason);
      }
      switched = true;
      await clock.sleep(POLL_MS);
      continue;
    }
    if (view.phase === Phase.Awake && !view.appStarting && (await hostAnswers(live, project, caller))) {
      return { ready: true, waitedMs, paused, appDown: view.appDown ?? null, apps: view.apps ?? [] };
    }
    if (view.phase === Phase.Asleep && !opened) {
      const opening = await sandbox.open(project, caller, app);
      if (!opening.ok) {
        throw new ToolRefusal(opening.reason);
      }
      opened = true;
      switched = true;
      paused = opening.paused;
    }
    if (waitedMs >= WAKE_CAP_MS) {
      return { ready: false, waitedMs, paused, appDown: null, apps: [] };
    }

    await clock.sleep(POLL_MS);
  }
}
