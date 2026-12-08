const SCHEME = /^https?:\/\//i;
const MAX_ORIGIN = 255;
const WWW = 'www.';
const LOCAL = /^(localhost|\[[\da-f:]+\])$/i;

export function originOfAddress(typed: unknown): string | null {
  const text = typeof typed === 'string' ? typed.trim() : '';
  if (!text || /\s/.test(text)) {
    return null;
  }

  const url = urlOf(SCHEME.test(text) ? text : `https://${text}`);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) {
    return null;
  }
  if (!url.hostname.includes('.') && !LOCAL.test(url.hostname)) {
    return null;
  }

  return url.origin.length <= MAX_ORIGIN ? url.origin : null;
}

function urlOf(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

const bareOf = (origin: string): string => origin.replace(`//${WWW}`, '//');

export const sameSite = (a: string, b: string): boolean => bareOf(a) === bareOf(b);

export function alternatesOf(origin: string): string[] {
  const bare = bareOf(origin);
  const other = origin === bare ? bare.replace('//', `//${WWW}`) : bare;

  return [origin, other];
}
