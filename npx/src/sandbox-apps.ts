import { appOf, type Framework } from '../../packages/dev-run/src/run-plan';
import type { AppChoice as Pick } from '../../inspect/src/host/app-root';
import { appsLineOf, type AppChoice } from '../../packages/share-protocol/src/apps';

const APP_ENV = 'FEEGA_APP';

type Found = { dir: string; framework: Framework };

export const startAppOf = (env: NodeJS.ProcessEnv): string | null => appOf(env[APP_ENV] ?? '');

export function sandboxChooser(say: (line: string) => void, found: (workspace: string) => Promise<Found[]>) {
  return async (apps: string[], workspace: string): Promise<string | null> => {
    const listed: AppChoice[] = (await found(workspace)).filter(({ dir }) => apps.includes(dir));
    say(appsLineOf(listed));

    return null;
  };
}

export const severalChooser = (sandboxed: boolean, workspace: string, ask: (apps: Pick[]) => Promise<string | null>) => (apps: Pick[]): Promise<string | null> => (sandboxed ? Promise.resolve(workspace) : ask(apps));
