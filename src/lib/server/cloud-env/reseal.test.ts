import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { openValue, sealValue } from './seal';
import { resealAll, resealRows, summaryLine } from '../../../../scripts/env-reseal.mjs';

const PROJECT = '33333333-3333-4333-8333-333333333333';
const newKey = () => randomBytes(32).toString('base64');
const OLD = [{ id: 'k1', key: newKey() }];
const NEW = { id: 'k2', key: newKey() };
const RING = [NEW, ...OLD];
const bound = (name: string) => ({ projectId: PROJECT, name });
const row = (key: string, value: string, ring = OLD) => ({ project_id: PROJECT, key, value_ciphertext: sealValue(ring, bound(key), value) });

describe('resealing env rows to the first key', () => {
  it('re-encrypts a row sealed under an older key so only the new key opens it', () => {
    const { updates } = resealRows([row('A', 'secret-a')], RING);

    expect(updates).toHaveLength(1);
    expect(updates[0].value_ciphertext.split(':')[1]).toBe('k2');
    expect(openValue([NEW], bound('A'), updates[0].value_ciphertext)).toBe('secret-a');
  });

  it('leaves a row already under the first key alone', () => {
    const { updates, counts } = resealRows([row('A', 'x', [NEW])], RING);

    expect(updates).toEqual([]);
    expect(counts).toMatchObject({ total: 1, current: 1, resealed: 0 });
  });

  it('counts a row it cannot open and does not touch it', () => {
    const { updates, counts } = resealRows([{ project_id: PROJECT, key: 'BAD', value_ciphertext: 'garbage' }, row('A', 'x')], RING);

    expect(counts).toMatchObject({ total: 2, unreadable: 1, resealed: 1 });
    expect(updates.map((one) => one.key)).toEqual(['A']);
  });

  it('prints counts and never a value', () => {
    const { counts } = resealRows([row('A', 'top-secret-value')], RING);

    expect(summaryLine(counts, 'dry run')).toBe('env-reseal (dry run): 1 rows, 0 already current, 1 to reseal, 0 unreadable');
    expect(summaryLine(counts, 'dry run')).not.toContain('top-secret');
  });
});

describe('resealAll against the table', () => {
  const seed = () => fakeDb({ cloud_project_env: [row('A', 'one'), row('B', 'two')] });

  it('changes nothing in a dry run', async () => {
    const db = seed();
    const before = JSON.stringify((db as unknown as { tables: unknown }).tables);

    const counts = await resealAll(db, RING, { apply: false });

    expect(counts).toMatchObject({ resealed: 2 });
    expect(JSON.stringify((db as unknown as { tables: unknown }).tables)).toBe(before);
  });

  it('writes the new ciphertext when applied, and a second run has nothing left to do', async () => {
    const db = seed();

    await resealAll(db, RING, { apply: true });
    const rows = (db as unknown as { tables: { cloud_project_env: { key: string; value_ciphertext: string }[] } }).tables.cloud_project_env;

    expect(rows.map((one) => openValue([NEW], bound(one.key), one.value_ciphertext))).toEqual(['one', 'two']);
    expect(await resealAll(db, RING, { apply: true })).toMatchObject({ resealed: 0, current: 2 });
  });
});
