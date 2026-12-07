const HOST_ONLY: { names: readonly string[]; prefixes: readonly string[] } = {
  names: ['FEEGA_WEB_URL', 'FEEGA_RELAY_URL'],
  prefixes: ['FEEGA_SHARE_']
};

const isHostOnly = (name: string): boolean => HOST_ONLY.names.includes(name) || HOST_ONLY.prefixes.some((prefix) => name.startsWith(prefix));

export function childEnvOf(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !isHostOnly(name)));
}

export function claimHostEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const read = { ...env };

  for (const name of Object.keys(env).filter(isHostOnly)) {
    delete env[name];
  }

  return read;
}
