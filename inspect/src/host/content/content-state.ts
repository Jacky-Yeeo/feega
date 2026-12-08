import type { FieldType, Input } from './field-types';
import type { PublishPolicy } from './publish-policy';
import type { TeamDraft, TeamSite } from './team-mode';

export enum Review {
  Editing = 'editing',
  Sent = 'sent'
}

export enum PublishStatus {
  Published = 'published',
  Waiting = 'waiting',
  Reverted = 'reverted'
}

export enum SiteHost {
  Vercel = 'vercel',
  Netlify = 'netlify',
  Cloudflare = 'cloudflare'
}

export type FieldView = { id: string; label: string; group: string; type: FieldType; input: Input; value: string; at: string; max?: number; choices?: string[]; problem?: string };

export type ChangedField = { id: string; label: string; group: string; type: FieldType; file: string; was: string; now: string; by?: string; time?: number };

export type PublishEntry = { id: string; status: PublishStatus; text: string; time: number; by: string; commit?: string; branch?: string; note?: string; fields: ChangedField[] };

export type ContentState = {
  fields: FieldView[];
  problems: string[];
  branch: string | null;
  base: string;
  review: Review;
  changed: ChangedField[];
  entries: PublishEntry[];
  policy: PublishPolicy;
  deploy: string;
  site: SiteHost | null;
  remote: boolean;
  team: TeamSite | null;
  drafts: TeamDraft[];
};
