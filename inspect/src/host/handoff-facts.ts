import { planCode } from './invite/code-plan';
import type { Files } from './invite/files';
import { detectSite } from './invite/site-detect';

export enum Code {
  Installed = 'installed',
  Missing = 'missing'
}

export type HandoffFacts = { site: string | null; studio: string | null; role: string | null; code: Code };

export type FactsPorts = {
  signedIn: () => Promise<boolean>;
  files: Files;
  feega: string;
  studio: () => Promise<string | null>;
  role: () => Promise<string | null>;
};

const orNone = (ask: () => Promise<string | null>): Promise<string | null> => ask().catch(() => null);

async function codeOf(files: Files, feega: string): Promise<Code> {
  const plan = await planCode(files, feega).catch(() => null);

  return plan && plan.framework !== null && plan.edits.length === 0 && plan.problems.length === 0 ? Code.Installed : Code.Missing;
}

export async function handoffFacts(ports: FactsPorts): Promise<HandoffFacts> {
  const [site, code] = await Promise.all([detectSite(ports.files), codeOf(ports.files, ports.feega)]);
  if (!(await ports.signedIn())) {
    return { site, studio: null, role: null, code };
  }
  const [studio, role] = await Promise.all([orNone(ports.studio), orNone(ports.role)]);

  return { site, studio, role, code };
}
