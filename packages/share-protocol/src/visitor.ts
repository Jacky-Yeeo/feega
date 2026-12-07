import type { Headers, VisitorInfo, VisitorRole } from './frame';

export const VISITOR_HEADER = 'x-feega-visitor';
export const VISIT_COOKIE = 'feega_visit';
export const HOST_VISIT_COOKIE = '__Host-feega_visit';
export const AUTH_PATH = '/__feega/auth';
export const HOST_PATH = '/host';
export const CLOSE_PATH = '/close';
export const EDITOR_SOCKET_PATH = '/feega-host';
export const GUEST_PREFIX = 'guest:';

export const isGuest = (userId: string) => userId.startsWith(GUEST_PREFIX);

export const AVATAR_URL_MAX_CHARS = 512;

const HTTPS_PREFIX = 'https://';
const ROLES: readonly string[] = ['editor', 'viewer', 'client'] satisfies VisitorRole[];

export const isVisitorRole = (role: unknown): role is VisitorRole => ROLES.includes(role as string);
const NON_ASCII = /[\u007f-￿]/g;

const asciiJson = (value: unknown) => JSON.stringify(value).replace(NON_ASCII, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function avatarUrlOf(value: unknown): string | undefined {
  const usable = typeof value === 'string' && value.startsWith(HTTPS_PREFIX) && value.length <= AVATAR_URL_MAX_CHARS;

  return usable ? value : undefined;
}

export const encodeVisitor = (visitor: VisitorInfo) => asciiJson({ userId: visitor.userId, name: visitor.name, role: visitor.role, avatar: visitor.avatar, guest: visitor.guest });

export function decodeVisitor(header: string | null | undefined): VisitorInfo | null {
  if (!header) {
    return null;
  }
  try {
    const value = JSON.parse(header) as Partial<VisitorInfo>;
    const valid = typeof value.userId === 'string' && value.userId !== '' && typeof value.name === 'string' && ROLES.includes(value.role as string);
    if (!valid) {
      return null;
    }

    const avatar = avatarUrlOf(value.avatar);

    return { userId: value.userId!, name: value.name!, role: value.role!, ...(avatar && { avatar }), ...(value.guest === true && { guest: true as const }) };
  } catch {
    return null;
  }
}

export const canEdit = (role: VisitorRole) => role === 'editor';

export function withVisitor(headers: Headers, visitor: VisitorInfo): Headers {
  const kept = Object.entries(headers).filter(([name]) => name.toLowerCase() !== VISITOR_HEADER);
  return { ...Object.fromEntries(kept), [VISITOR_HEADER]: encodeVisitor(visitor) };
}
