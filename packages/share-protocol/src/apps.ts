export const APPS_LINE = 'feega: apps:';

export type AppChoice = { dir: string; framework: string };

const MAX_CHOICES = 40;
const DIR = /^([A-Za-z0-9._@-]+(\/[A-Za-z0-9._@-]+)*)?$/;
const FRAMEWORK = /^[a-z0-9-]+$/;

export const appsLineOf = (choices: readonly AppChoice[]): string => `${APPS_LINE} ${choices.map(({ dir, framework }) => `${dir}:${framework}`).join(',')}`;

export function appsOfLine(line: string): AppChoice[] {
  if (!line.startsWith(APPS_LINE)) {
    return [];
  }

  return line
    .slice(APPS_LINE.length)
    .trim()
    .split(',')
    .map((entry) => entry.split(':'))
    .filter(([dir, framework, ...rest]) => rest.length === 0 && DIR.test(dir) && !dir.split('/').some((s) => s === '..' || s === '.') && FRAMEWORK.test(framework ?? ''))
    .map(([dir, framework]) => ({ dir, framework }))
    .slice(0, MAX_CHOICES);
}
