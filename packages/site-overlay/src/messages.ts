import type { OverlayField } from './overlay';

export const CHANNEL = 'feega-site-overlay';

export enum Msg {
  Hello = 'hello',
  Ready = 'ready',
  Fields = 'fields',
  Draft = 'draft',
  Reset = 'reset',
  Rebase = 'rebase',
  Focus = 'focus',
  Pick = 'pick',
  Navigate = 'navigate'
}

export type ToPage = { channel: typeof CHANNEL } & ({ msg: Msg.Hello } | { msg: Msg.Fields; fields: OverlayField[] } | { msg: Msg.Draft; id: string; text: string } | { msg: Msg.Reset; id: string } | { msg: Msg.Rebase; id: string; text: string } | { msg: Msg.Focus; id: string });

export type FromPage = { channel: typeof CHANNEL } & ({ msg: Msg.Ready; route: string; texts: string[] } | { msg: Msg.Pick; id: string } | { msg: Msg.Navigate; route: string });

export const isMessage = (data: unknown): data is ToPage | FromPage => typeof data === 'object' && data !== null && (data as { channel?: unknown }).channel === CHANNEL;
