import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generationFor, prismaGenerate } from './prisma-generate';

const EXEC = ['npm', 'exec', '--'];

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'prisma-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

describe('the prisma client a project needs before it starts', () => {
  it('is generated with the package manager exec prefix', () => {
    expect(prismaGenerate('generator client { provider = "prisma-client-js" }', EXEC)).toEqual(['npm', 'exec', '--', 'prisma', 'generate']);
  });

  it('is generated with typed SQL when the schema asks for it, as in epic-stack', () => {
    expect(prismaGenerate('previewFeatures = ["typedSql"]', EXEC)).toEqual(['npm', 'exec', '--', 'prisma', 'generate', '--sql']);
  });

  it('is not needed without a schema', () => {
    expect(prismaGenerate(null, EXEC)).toBeNull();
  });
});

describe('when the client is generated', () => {
  const schema = { 'prisma/schema.prisma': 'generator client {}' };

  it('after an install, because the schema may have changed with the packages', async () => {
    expect(await generationFor(app(schema), '/nowhere', EXEC, true)).toEqual(['npm', 'exec', '--', 'prisma', 'generate']);
  });

  it('when no client has been generated yet', async () => {
    const root = app(schema);

    expect(await generationFor(root, root, EXEC, false)).not.toBeNull();
  });

  it('not again once the client exists', async () => {
    const root = app({ ...schema, 'node_modules/.prisma/client/index.js': '' });

    expect(await generationFor(root, root, EXEC, false)).toBeNull();
  });

  it('never for a project with no schema', async () => {
    expect(await generationFor(app({ 'package.json': '{}' }), '/nowhere', EXEC, true)).toBeNull();
  });
});
