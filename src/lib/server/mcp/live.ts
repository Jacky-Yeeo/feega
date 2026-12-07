import { AskKind } from '../../../../packages/share-protocol/src/ask';
import { Surface, ToolRefusal, type Asker, type LivePort, type Place, type ProjectInfo } from './ports';

export type LiveDeps = {
  places: (project: ProjectInfo) => Promise<Place[]>;
  askers: Record<Surface, Asker>;
};

const BROWSER_KINDS: ReadonlySet<AskKind> = new Set([AskKind.Selection, AskKind.Changes, AskKind.Screenshot, AskKind.ReadFile, AskKind.WriteFile]);

const TAKES: Record<Surface, (kind: AskKind) => boolean> = {
  [Surface.Relay]: () => true,
  [Surface.Cloud]: (kind) => BROWSER_KINDS.has(kind)
};

const reasonOf = (failure: unknown): string => (failure instanceof ToolRefusal ? failure.message : 'the connection failed');

export function liveOf({ places, askers }: LiveDeps): LivePort {
  return {
    places,
    ask: async (project, caller, kind, args) => {
      const candidates = (await places(project)).filter((place) => TAKES[place.surface](kind));
      const failures: string[] = [];

      for (const place of candidates) {
        try {
          const answer = await askers[place.surface]({ project, caller, kind, place, ...(args && { args }) });

          return { ...answer, place };
        } catch (failure) {
          failures.push(`${place.surface}: ${reasonOf(failure)}`);
        }
      }

      if (failures.length) {
        throw new ToolRefusal(`Feega could not get an answer. ${failures.join('. ')}.`);
      }

      return null;
    }
  };
}
