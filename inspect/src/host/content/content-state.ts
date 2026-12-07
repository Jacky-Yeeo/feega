import type { FieldType, Input } from './field-types';

export enum Review {
  Editing = 'editing',
  Sent = 'sent'
}

export type FieldView = { id: string; label: string; group: string; type: FieldType; input: Input; value: string; at: string; max?: number; choices?: string[]; problem?: string };

export type ChangedField = { id: string; label: string; group: string; type: FieldType; was: string; now: string };

export type ContentState = { fields: FieldView[]; problems: string[]; branch: string | null; base: string; review: Review; changed: ChangedField[] };
