import type { LiveAt } from './class-patch';

const AT = /^(.+):(\d+):(\d+)$/;

export function liveAtOf(raw: string): LiveAt | null {
  const m = raw.match(AT);
  return m ? { file: m[1].replace(/^\.?\//, ''), line: Number(m[2]), col: Number(m[3]) } : null;
}
