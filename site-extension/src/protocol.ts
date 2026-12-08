import type { FromPage, ToPage } from '@feega/site-overlay/messages';

export enum Ask {
  SignIn = 'sign-in',
  SignOut = 'sign-out',
  Account = 'account',
  Api = 'api',
  Relay = 'relay',
  FromPage = 'from-page'
}

export type Request =
  | { ask: Ask.SignIn | Ask.SignOut | Ask.Account }
  | { ask: Ask.Api; path: string; init?: { method?: string; body?: string } }
  | { ask: Ask.Relay; message: ToPage }
  | { ask: Ask.FromPage; message: FromPage };

export type AccountReply = { ok: true; email: string | null };

export type ApiReply = { status: number; body: Record<string, any> };

export type SiteInfo = { origin: string; slug: string };

export const SITES_PATH = '/api/v1/site-edit/sites';
