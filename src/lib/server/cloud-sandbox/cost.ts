import { MEMORY_GB, VCPUS } from './limits';

export const WORST_CASE_CPU_SHARE = 1;

const MS_PER_HOUR = 3_600_000;
const MIN_BILLED_MS = 60_000;
const CPU_MICROS_PER_VCPU_HOUR = 128_000;
const MEMORY_MICROS_PER_GB_HOUR = 21_200;
const SNAPSHOT_MICROS_PER_GB_MONTH = 80_000;
const BYTES_PER_GB = 1_000_000_000;
const DAYS_PER_MONTH = 30;

export type Booking = { micros: number; worstCase: boolean };

type Measured = { durationMs: number | null; activeCpuMs: number | null; deadlineWallMs: number | null };

const memoryMicros = (wallMs: number) => (Math.max(wallMs, MIN_BILLED_MS) / MS_PER_HOUR) * MEMORY_GB * MEMORY_MICROS_PER_GB_HOUR;

const cpuMicros = (activeMs: number) => (activeMs / MS_PER_HOUR) * CPU_MICROS_PER_VCPU_HOUR;

export function bookSession({ durationMs, activeCpuMs, deadlineWallMs }: Measured): Booking {
  const wallMs = durationMs ?? deadlineWallMs;
  if (wallMs === null) {
    return { micros: 0, worstCase: true };
  }

  const worstCase = durationMs === null || activeCpuMs === null;
  const activeMs = activeCpuMs ?? wallMs * VCPUS * WORST_CASE_CPU_SHARE;

  return { micros: Math.round(memoryMicros(wallMs) + cpuMicros(activeMs)), worstCase };
}

export function runningCost({ startedAtMs }: { startedAtMs: number }, nowMs: number): number {
  return bookSession({ durationMs: null, activeCpuMs: null, deadlineWallMs: Math.max(0, nowMs - startedAtMs) }).micros;
}

export function snapshotMicrosPerMonth(bytes: number): number {
  return Math.round((bytes / BYTES_PER_GB) * SNAPSHOT_MICROS_PER_GB_MONTH);
}

export function snapshotMicrosPerDay(bytes: number | null): number {
  if (!bytes) {
    return 0;
  }

  return Math.round(((bytes / BYTES_PER_GB) * SNAPSHOT_MICROS_PER_GB_MONTH) / DAYS_PER_MONTH);
}
