import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const SCHEMAS = ['prisma/schema.prisma', 'schema.prisma'];
const CLIENT = 'node_modules/.prisma/client/index.js';
const TYPED_SQL = /typedSql/;

export function prismaGenerate(schema: string | null, exec: string[]): string[] | null {
  if (schema === null) {
    return null;
  }

  return [...exec, 'prisma', 'generate', ...(TYPED_SQL.test(schema) ? ['--sql'] : [])];
}

const has = (path: string) => access(path).then(() => true, () => false);

async function schemaOf(appRoot: string): Promise<string | null> {
  for (const file of SCHEMAS) {
    const text = await readFile(join(appRoot, file), 'utf8').catch(() => null);
    if (text !== null) {
      return text;
    }
  }

  return null;
}

export async function generationFor(appRoot: string, workspace: string, exec: string[], installedNow: boolean): Promise<string[] | null> {
  const argv = prismaGenerate(await schemaOf(appRoot), exec);
  if (argv === null || installedNow) {
    return argv;
  }

  const present = (await has(join(appRoot, CLIENT))) || (await has(join(workspace, CLIENT)));

  return present ? null : argv;
}
