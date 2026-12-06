import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { KeyProblem, keyOf, openValue, sealValue } from './seal';

const KEY = randomBytes(32).toString('base64');
const BOUND = { projectId: 'p1', name: 'DATABASE_URL' };

describe('sealed env values', () => {
  it('opens what it sealed', () => {
    const sealed = sealValue(KEY, BOUND, 'postgres://u:p@db/x');

    expect(openValue(KEY, BOUND, sealed)).toBe('postgres://u:p@db/x');
  });

  it('keeps the plaintext out of the ciphertext', () => {
    expect(sealValue(KEY, BOUND, 'hunter2-hunter2')).not.toContain('hunter2');
  });

  it('seals the same value to a different ciphertext each time', () => {
    expect(sealValue(KEY, BOUND, 'same')).not.toBe(sealValue(KEY, BOUND, 'same'));
  });

  it('seals an empty value', () => {
    expect(openValue(KEY, BOUND, sealValue(KEY, BOUND, ''))).toBe('');
  });

  it('refuses a ciphertext moved to another project', () => {
    const sealed = sealValue(KEY, BOUND, 'x');

    expect(() => openValue(KEY, { ...BOUND, projectId: 'p2' }, sealed)).toThrow();
  });

  it('refuses a ciphertext moved to another name', () => {
    const sealed = sealValue(KEY, BOUND, 'x');

    expect(() => openValue(KEY, { ...BOUND, name: 'OTHER' }, sealed)).toThrow();
  });

  it('refuses a tampered ciphertext', () => {
    const sealed = sealValue(KEY, BOUND, 'x');
    const tampered = `${sealed.slice(0, -2)}${sealed.endsWith('AA') ? 'BB' : 'AA'}`;

    expect(() => openValue(KEY, BOUND, tampered)).toThrow();
  });

  it('refuses another key', () => {
    const sealed = sealValue(KEY, BOUND, 'x');

    expect(() => openValue(randomBytes(32).toString('base64'), BOUND, sealed)).toThrow();
  });

  it('does not put the value in the error of a failed open', () => {
    const sealed = sealValue(KEY, BOUND, 'super-secret-value');

    expect(() => openValue(randomBytes(32).toString('base64'), BOUND, sealed)).not.toThrow(/super-secret-value/);
  });
});

describe('the sealing key', () => {
  it('accepts 32 bytes in base64', () => {
    expect(keyOf({ CLOUD_ENV_KEY: KEY })).toEqual({ key: KEY });
  });

  it('is missing when unset', () => {
    expect(keyOf({})).toEqual({ problem: KeyProblem.Missing });
  });

  it('is wrong when it is not 32 bytes', () => {
    expect(keyOf({ CLOUD_ENV_KEY: Buffer.from('short').toString('base64') })).toEqual({ problem: KeyProblem.Length });
  });
});
