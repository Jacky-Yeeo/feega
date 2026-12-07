import { describe, expect, it } from 'vitest';
import { EnvProblem, EnvProblemKind } from './problem';
import { envOf, listEnv, putEnv, removeEnv } from './store';
import { fakeVaultDb } from './testing/fake-vault-db';

const PROJECT = '33333333-3333-4333-8333-333333333333';
const SCOPE = { projectId: PROJECT, userId: 'ada' };

describe('storing a project env in Vault', () => {
  it('keeps each value in Vault and only the name in the table', async () => {
    const db = fakeVaultDb();

    await putEnv(db, SCOPE, [{ key: 'DATABASE_URL', value: 'postgres://secret-host/db' }]);

    expect(JSON.stringify(db.mappings)).not.toContain('secret-host');
    expect([...db.vault.values()]).toEqual(['postgres://secret-host/db']);
    expect(db.mappings[0]).toMatchObject({ project_id: PROJECT, name: 'DATABASE_URL', updated_by: 'ada' });
  });

  it('replaces a value in place', async () => {
    const db = fakeVaultDb();
    await putEnv(db, SCOPE, [{ key: 'A', value: 'old' }]);
    await putEnv(db, SCOPE, [{ key: 'A', value: 'new' }]);

    expect(db.mappings).toHaveLength(1);
    expect([...db.vault.values()]).toEqual(['new']);
  });

  it('lists names and update times, never a value', async () => {
    const db = fakeVaultDb();
    await putEnv(db, SCOPE, [{ key: 'B', value: 'two' }, { key: 'A', value: 'one' }]);

    const listed = await listEnv(db, PROJECT);

    expect(listed.map((one) => one.key)).toEqual(['A', 'B']);
    expect(JSON.stringify(listed)).not.toMatch(/one|two/);
  });

  it('refuses a write that would pass the cap, and writes nothing', async () => {
    const db = fakeVaultDb();
    await putEnv(db, SCOPE, Array.from({ length: 100 }, (_, i) => ({ key: `K${i}`, value: 'x' })));

    expect(await putEnv(db, SCOPE, [{ key: 'ONE_MORE', value: 'x' }])).toEqual({ full: true });
    expect(db.mappings).toHaveLength(100);
  });

  it('deletes the secret with the name', async () => {
    const db = fakeVaultDb();
    await putEnv(db, SCOPE, [{ key: 'A', value: '1' }]);

    await removeEnv(db, PROJECT, 'A');

    expect(db.mappings).toEqual([]);
    expect(db.vault.size).toBe(0);
  });
});

describe('reading a project env for the sandbox', () => {
  it('returns every value by name', async () => {
    const db = fakeVaultDb();
    await putEnv(db, SCOPE, [{ key: 'A', value: '1' }, { key: 'B', value: '2' }]);

    expect(await envOf(db, PROJECT)).toEqual({ A: '1', B: '2' });
  });

  it('is empty for a project with no variables', async () => {
    expect(await envOf(fakeVaultDb(), PROJECT)).toEqual({});
  });

  it('refuses, rather than boot without them, when Vault cannot be read, and shows no value', async () => {
    const db = fakeVaultDb();
    await putEnv(db, SCOPE, [{ key: 'A', value: 'secret-one' }]);
    db.failValues = true;

    const failure = await envOf(db, PROJECT).catch((error) => error);

    expect(failure).toBeInstanceOf(EnvProblem);
    expect(failure).toMatchObject({ kind: EnvProblemKind.Unreadable });
    expect(failure.message).not.toContain('secret-one');
  });
});
