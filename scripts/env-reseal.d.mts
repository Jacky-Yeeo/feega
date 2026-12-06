export type Ring = { id: string; key: string }[];
export type Row = { project_id: string; key: string; value_ciphertext: string };
export type Counts = { total: number; current: number; resealed: number; unreadable: number };

export function resealRows(rows: Row[], ring: Ring): { updates: Row[]; counts: Counts };
export function resealAll(db: unknown, ring: Ring, options: { apply: boolean }): Promise<Counts>;
export function summaryLine(counts: Counts, mode: string): string;
export function ringOf(text: string | undefined): Ring;
