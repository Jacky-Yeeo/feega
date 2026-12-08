import { StartCause } from './start-cause';

export enum Recovery {
  None = 'none',
  PickApp = 'pick-app',
  PickScript = 'pick-script',
  Install = 'install'
}

export const DOCS_URL = 'https://docs.feega.app/getting-started/install/';

export const NO_APP_MESSAGE = `No web project found here or in the folders below it. Feega needs a folder with a package.json and a framework (Vite, Next.js, SvelteKit, Astro, Nuxt and others) or a dev script. Docs: ${DOCS_URL}`;

const DEPS_MESSAGE = "Dependencies aren't installed.";

export type Reason = { cause?: StartCause; refused: string; scripts?: string[]; apps?: string[] };

type CauseRow = { recovery: Recovery; message: (reason: Reason) => string };

const ATTACH_HINT = 'start it yourself and run: npx feega --url <address>';

const sentence = (raw: string) => raw.charAt(0).toUpperCase() + raw.slice(1);

const scriptsShown = (scripts: string[] = []) => (scripts.length ? `scripts: ${scripts.join(', ')}` : 'no scripts');

const CAUSES: Partial<Record<StartCause, CauseRow>> = {
  [StartCause.NoPackage]: { recovery: Recovery.PickApp, message: () => NO_APP_MESSAGE },
  [StartCause.NoScript]: { recovery: Recovery.PickScript, message: ({ scripts }) => `No dev script in package.json (${scriptsShown(scripts)}). Add "dev": "<command>", or ${ATTACH_HINT}` },
  [StartCause.ChooseApp]: { recovery: Recovery.None, message: ({ apps = [] }) => `This repository holds ${apps.length} apps. Open one: ${apps.map((app) => `npx feega ./${app}`).join(', ')}` },
  [StartCause.MissingDeps]: { recovery: Recovery.Install, message: () => DEPS_MESSAGE },
  [StartCause.MissingModule]: { recovery: Recovery.Install, message: () => DEPS_MESSAGE },
  [StartCause.Timeout]: { recovery: Recovery.None, message: ({ refused }) => `${sentence(refused)}. Run its start command in a terminal to see why, or ${ATTACH_HINT}` },
  [StartCause.Exited]: { recovery: Recovery.None, message: ({ refused }) => `${sentence(refused)}. Fix the error in the logs, then start it again.` }
};

export const recoveryOf = (cause: StartCause | undefined): Recovery => (cause && CAUSES[cause]?.recovery) || Recovery.None;

export const friendlyReason = (reason: Reason): string => (reason.cause && CAUSES[reason.cause]?.message(reason)) || reason.refused;

export const commandFor = (run: string[], script: string): string => [...run, script].join(' ');

export const devCommandOf = (run: string[], scripts: string[], answer: string): string => (scripts.includes(answer) ? commandFor(run, answer) : answer);

export const scriptOfCommand = (command: string, scripts: string[]): string | null => scripts.find((script) => command.trim().endsWith(` ${script}`)) ?? null;
