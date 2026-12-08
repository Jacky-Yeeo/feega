const QUOTES = ['"', "'"];
const COMMENT = '#';

function valueOf(raw: string): string {
  const quote = raw[0];
  if (QUOTES.includes(quote) && raw.indexOf(quote, 1) > 0) {
    return raw.slice(1, raw.indexOf(quote, 1));
  }

  return raw.replace(/\s+#.*$/, '');
}

export function dotenvOf(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, '');
    const eq = line.indexOf('=');
    if (!line || line.startsWith(COMMENT) || eq < 1) {
      continue;
    }
    out[line.slice(0, eq).trim()] = valueOf(line.slice(eq + 1).trim());
  }

  return out;
}

export const varsFor = (names: string[], env: Record<string, string>): { key: string; value: string }[] => names.filter((name) => env[name]).map((key) => ({ key, value: env[key] }));
