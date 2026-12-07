export const NAMES_ENV = 'FEEGA_APP_ENV_NAMES';
const HIDDEN = '[hidden]';
const MIN_VALUE_CHARS = 4;
const MIN_LINE_CHARS = 6;
const URL_PASSWORD = /^[a-z][a-z0-9+.-]*:\/\/[^:@/\s]*:([^@/]+)@/i;

export type Redactor = (text: string) => string;

function formsOf(value: string): string[] {
  const lines = value.split(/\r?\n/).map((line) => line.trim());
  const password = URL_PASSWORD.exec(value)?.[1];

  return [
    value,
    ...(lines.length > 1 ? lines.filter((line) => line.length >= MIN_LINE_CHARS) : []),
    encodeURIComponent(value),
    Buffer.from(value).toString('base64'),
    ...(password ? [password] : [])
  ];
}

export function redactorOf(env: Record<string, string | undefined>): Redactor {
  const names = (env[NAMES_ENV] ?? '').split(',').filter(Boolean);
  const values = names.map((name) => env[name]).filter((value): value is string => Boolean(value) && value!.length >= MIN_VALUE_CHARS);
  const secrets = [...new Set(values.flatMap(formsOf))].filter((form) => form.length >= MIN_VALUE_CHARS).sort((a, b) => b.length - a.length);

  return (text) => secrets.reduce((shown, secret) => shown.split(secret).join(HIDDEN), text);
}
