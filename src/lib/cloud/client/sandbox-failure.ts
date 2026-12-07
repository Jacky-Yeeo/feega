import type { AppChoice } from '../../../../packages/share-protocol/src/apps';

export type Failure = { stage: string | null; reason: string | null };

export type AppReport = { state: 'up' | 'down' | 'starting'; reason: string | null; apps?: AppChoice[]; env?: string[] } | null;

const FALLBACK = 'The sandbox could not start.';

const HEADLINE: Record<string, string> = {
  host: 'Could not install the Feega host.',
  tarball: 'Could not download the repository.',
  start: 'The project did not start.',
  share: 'The project started but never went live.',
  create: FALLBACK,
  wake: 'The sandbox could not wake.',
  bootstrap: FALLBACK
};

const sentence = (headline: string, reason: string | null): string => (reason ? `${headline} ${reason}` : headline);

export const failureText = ({ stage, reason }: Failure): string => sentence((stage && HEADLINE[stage]) || FALLBACK, reason);

const emptyEnv = (env: string[] | undefined): string => (env?.length ? ` Empty in .env: ${env.join(', ')}.` : '');

export const appNotice = (app: AppReport): string | null => (app?.state === 'down' ? `${sentence('The app is not running.', app.reason)}${emptyEnv(app.env)}` : null);
