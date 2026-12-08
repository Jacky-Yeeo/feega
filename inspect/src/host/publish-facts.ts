import type { Files } from './invite/files';
import { detectSite } from './invite/site-detect';

export type PublishFacts = { site: string | null; studio: string | null; role: string | null };

export type FactsPorts = {
  signedIn: () => Promise<boolean>;
  files: Files;
  studio: () => Promise<string | null>;
  role: () => Promise<string | null>;
};

const orNone = (ask: () => Promise<string | null>): Promise<string | null> => ask().catch(() => null);

export async function publishFacts(ports: FactsPorts): Promise<PublishFacts> {
  const site = await detectSite(ports.files);
  if (!(await ports.signedIn())) {
    return { site, studio: null, role: null };
  }
  const [studio, role] = await Promise.all([orNone(ports.studio), orNone(ports.role)]);

  return { site, studio, role };
}
