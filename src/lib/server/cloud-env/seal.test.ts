import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { KeyProblem, keyringOf, openValue, sealValue } from './seal';

const newKey = () => randomBytes(32).toString('base64');
const KEY = [{ id: 'k1', key: newKey() }];
const OTHER = [{ id: 'k1', key: newKey() }];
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

    expect(() => openValue(OTHER, BOUND, sealed)).toThrow();
  });

  it('does not put the value in the error of a failed open', () => {
    const sealed = sealValue(KEY, BOUND, 'super-secret-value');

    expect(() => openValue(OTHER, BOUND, sealed)).not.toThrow(/super-secret-value/);
  });
});

describe('the keyring', () => {
  const b64 = newKey();

  it('seals with the first key and names it in the ciphertext', () => {
    const ring = [{ id: 'k2', key: newKey() }, { id: 'k1', key: newKey() }];

    expect(sealValue(ring, BOUND, 'x').split(':').slice(0, 2)).toEqual(['v2', 'k2']);
  });

  it('opens a value sealed under an older key while a newer one leads', () => {
    const old = [{ id: 'k1', key: newKey() }];
    const sealed = sealValue(old, BOUND, 'kept');

    expect(openValue([{ id: 'k2', key: newKey() }, ...old], BOUND, sealed)).toBe('kept');
  });

  it('refuses a value whose key id is no longer in the ring', () => {
    const sealed = sealValue([{ id: 'gone', key: newKey() }], BOUND, 'x');

    expect(() => openValue(KEY, BOUND, sealed)).toThrow();
  });

  it('reads CLOUD_ENV_KEYS, newest first', () => {
    const other = newKey();

    expect(keyringOf({ CLOUD_ENV_KEYS: `k2:${b64},k1:${other}` })).toEqual({ ring: [{ id: 'k2', key: b64 }, { id: 'k1', key: other }] });
  });

  it('is missing when unset or empty', () => {
    expect(keyringOf({})).toEqual({ problem: KeyProblem.Missing });
    expect(keyringOf({ CLOUD_ENV_KEYS: '' })).toEqual({ problem: KeyProblem.Missing });
  });

  it('is wrong when a key is not 32 bytes', () => {
    expect(keyringOf({ CLOUD_ENV_KEYS: `k1:${Buffer.from('short').toString('base64')}` })).toEqual({ problem: KeyProblem.Length });
  });

  it('is wrong when an entry has no id or the id repeats', () => {
    expect(keyringOf({ CLOUD_ENV_KEYS: b64 })).toEqual({ problem: KeyProblem.Format });
    expect(keyringOf({ CLOUD_ENV_KEYS: `k1:${b64},k1:${newKey()}` })).toEqual({ problem: KeyProblem.Format });
  });
});
