export type Verdict = { ok: true } | { ok: false; reason: string; quiet?: boolean };

export const ALLOWED: Verdict = { ok: true };

export const refused = (reason: string): Verdict => ({ ok: false, reason });
