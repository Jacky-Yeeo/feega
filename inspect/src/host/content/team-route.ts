import { liveAtOf } from '@feega/live-edit/live-at';
import { routeOfPath } from '@feega/site-text/routes';

export type TeamDraft = { route: string; original: string; text: string; by: string; at: string; status: string };

export const routeOfField = (at: string): string | null => routeOfPath(liveAtOf(at)?.file ?? '');
