const HIDDEN = '[hidden]';
const MIN_HIDDEN_CHARS = 4;

export function hide(text: string, values: Iterable<string>): string {
  const secrets = [...values].filter((value) => value.length >= MIN_HIDDEN_CHARS).sort((a, b) => b.length - a.length);

  return secrets.reduce((shown, secret) => shown.split(secret).join(HIDDEN), text);
}
