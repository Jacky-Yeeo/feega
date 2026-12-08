type Row = { name: string; nextStep: string };

const RESTART_STEP = 'Restart with `npx feega` so Feega starts the dev server.';

const FRAMEWORKS: Record<string, Row> = {
  astro: { name: 'Astro', nextStep: 'Update Feega, then restart it with `npx feega` so it starts the dev server.' },
  nuxt: { name: 'Nuxt', nextStep: RESTART_STEP },
  sveltekit: { name: 'SvelteKit', nextStep: 'Add the feega-source-map plugin to vite.config, or restart with `npx feega`.' },
  vite: { name: 'Vite', nextStep: 'Add the feega-source-map plugin to vite.config, or restart with `npx feega`.' },
  'react-router': { name: 'React Router', nextStep: 'Add the feega-source-map plugin to vite.config, or restart with `npx feega`.' },
  next: { name: 'Next.js', nextStep: RESTART_STEP }
};

const UNKNOWN: Row = { name: '', nextStep: 'Add the feega-source-map plugin, or restart with `npx feega`.' };

const rowOf = (framework: string | null): Row => (framework && FRAMEWORKS[framework]) || UNKNOWN;

const MISS = "Feega can't find the source for this element.";

export const clickMiss = (framework: string | null): string => `${MISS} ${rowOf(framework).nextStep}`;

export function startupHint(framework: string | null): string {
  const { name } = rowOf(framework);

  return `No source info in this ${name ? `${name} ` : ''}page, so clicks select nothing.`;
}

export const ATTACHED_NOTICE = "Attached to a dev server Feega didn't start: selecting works, editing needs Feega's plugin or Let Feega start it.";

export const MATCHED_NOTICE = 'Elements here are matched to your files by text. Selecting works; edits go through the agent.';

export const noticeOf = (framework: string | null, attachedGuess: boolean): string => (attachedGuess ? ATTACHED_NOTICE : startupHint(framework));

const nextStepOf = (framework: string | null): string => rowOf(framework).nextStep;

export const terminalLine = (framework: string | null): string => `feega: ${startupHint(framework)} ${nextStepOf(framework)}`;
