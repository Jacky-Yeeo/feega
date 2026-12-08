export const RETURN_PARAM = 'next';

const PROBE_ORIGIN = 'https://return.invalid';
const SAFE_START = /^\/(?![/\\])/;
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;

export function returnPathOf(raw: string | null | undefined): string | null {
  if (!raw || !SAFE_START.test(raw) || CONTROL_CHAR.test(raw)) {
    return null;
  }

  const parsed = new URL(raw, PROBE_ORIGIN);
  if (parsed.origin !== PROBE_ORIGIN) {
    return null;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function loginPathFor(url: URL): string {
  const query = new URLSearchParams({ [RETURN_PARAM]: `${url.pathname}${url.search}` });
  return `/login?${query}`;
}

const GATED_PREFIXES = ['/app', '/studio'];

export function dashboardGateFor(url: URL): string | null {
  const path = url.pathname;
  const gated = GATED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

  return gated ? loginPathFor(url) : null;
}
