import type { Account, Allowance } from '../abuse';

export const TRUSTED_ACCOUNT: Account = { emailConfirmed: true, createdAtMs: 0 };

export const ROOMY_ALLOWANCE: Allowance = { concurrentPerUser: 99, concurrentPerOrg: 99, dailyHoursPerUser: 24, skipsAccountAge: true, onCloudPlan: true };
