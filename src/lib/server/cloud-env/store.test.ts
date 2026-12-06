import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sealValue } from './seal';
import { EnvProblem, EnvProblemKind } from './problem';
import { envOf } from './store';

const PROJECT = '33333333-3333-4333-8333-333333333333';
const RING = [{ id: 'k1', key: randomBytes(32).toString('base64') }];
const row = (key: string, value_ciphertext: string) => ({ project_id: PROJECT, key, value_ciphertext, org_id: 'o', created_by: 'u', updated_at: 'now' });

describe('reading a project env for the sandbox', () => {
  it('opens every row', async () => {
    const db = fakeDb({ cloud_project_env: [row('A', sealValue(RING, { projectId: PROJECT, name: 'A' }, '1')), row('B', sealValue(RING, { projectId: PROJECT, name: 'B' }, '2'))] });

    expect(await envOf(db, RING, PROJECT)).toEqual({ A: '1', B: '2' });
  });

  it('is empty for a project with no rows, key or not', async () => {
    expect(await envOf(fakeDb(), null, PROJECT)).toEqual({});
    expect(await envOf(fakeDb(), RING, PROJECT)).toEqual({});
  });

  it('refuses, rather than boot without them, when rows exist and the key is missing', async () => {
    const db = fakeDb({ cloud_project_env: [row('A', 'v2:k1:x:y:z')] });

    await expect(envOf(db, null, PROJECT)).rejects.toMatchObject({ kind: EnvProblemKind.KeyMissing });
  });

  it('names the variable of a row that cannot be opened, and never shows a value', async () => {
    const db = fakeDb({ cloud_project_env: [row('GOOD', sealValue(RING, { projectId: PROJECT, name: 'GOOD' }, 'secret-one')), row('BROKEN', 'garbage')] });

    const failure = await envOf(db, RING, PROJECT).catch((error) => error);

    expect(failure).toBeInstanceOf(EnvProblem);
    expect(failure).toMatchObject({ kind: EnvProblemKind.Unreadable, key: 'BROKEN' });
    expect(failure.message).not.toContain('secret-one');
  });
});
