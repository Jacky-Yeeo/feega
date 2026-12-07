import type { SupabaseClient } from '@supabase/supabase-js';

type Mapping = { project_id: string; org_id: string; name: string; secret_id: string; updated_at: string; updated_by: string | null };

export type FakeVaultDb = SupabaseClient & {
  mappings: Mapping[];
  vault: Map<string, string>;
  failValues: boolean;
  calls: string[];
};

const ORG = 'org';

export function fakeVaultDb(): FakeVaultDb {
  const mappings: Mapping[] = [];
  const vault = new Map<string, string>();
  const state = { failValues: false, calls: [] as string[] };

  const rpc = async (fn: string, args: Record<string, string>) => {
    state.calls.push(fn);
    if (fn === 'cloud_env_set') {
      const existing = mappings.find((row) => row.project_id === args.p_project && row.name === args.p_name);
      const secretId = existing?.secret_id ?? crypto.randomUUID();
      vault.set(secretId, args.p_value);
      if (existing) {
        existing.updated_at = new Date().toISOString();
        existing.updated_by = args.p_user;
      } else {
        mappings.push({ project_id: args.p_project, org_id: ORG, name: args.p_name, secret_id: secretId, updated_at: new Date().toISOString(), updated_by: args.p_user });
      }
      return { data: null, error: null };
    }
    if (fn === 'cloud_env_delete') {
      const at = mappings.findIndex((row) => row.project_id === args.p_project && row.name === args.p_name);
      if (at >= 0) {
        vault.delete(mappings[at].secret_id);
        mappings.splice(at, 1);
      }
      return { data: null, error: null };
    }
    if (fn === 'cloud_env_values') {
      if (state.failValues) {
        return { data: null, error: { message: 'vault unavailable' } };
      }
      const rows = mappings.filter((row) => row.project_id === args.p_project).map((row) => ({ name: row.name, value: vault.get(row.secret_id) }));
      return { data: rows, error: null };
    }
    return { data: null, error: { message: `unknown function ${fn}` } };
  };

  const from = (table: string) => {
    let project = '';
    const builder = {
      select: () => builder,
      eq: (_column: string, value: string) => ((project = value), builder),
      order: () => builder,
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({
          data: table === 'cloud_project_env' ? mappings.filter((row) => row.project_id === project).sort((a, b) => a.name.localeCompare(b.name)).map(({ name, updated_at }) => ({ name, updated_at })) : [],
          error: null
        }).then(resolve)
    };
    return builder;
  };

  return Object.defineProperties({ rpc, from, mappings, vault } as object, {
    failValues: { get: () => state.failValues, set: (value: boolean) => (state.failValues = value) },
    calls: { get: () => state.calls }
  }) as unknown as FakeVaultDb;
}
