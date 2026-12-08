import type { Editability } from './editability';

export enum MediaAttribute {
  Src = 'src',
  Alt = 'alt'
}

export enum Placement {
  After = 'after',
  Replace = 'replace'
}

export type Probe = { at: string; editability: Editability; hint: string | null; tag: string; text?: string; src?: string; alt?: string; choices?: string[] };
