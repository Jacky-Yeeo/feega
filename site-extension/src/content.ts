import { startRuntime } from '@feega/site-overlay/runtime-core';
import { Ask, type Request } from './protocol';

const GUARD = '__feegaSiteEditor';
const FROM_PANEL = 'extension';

function start() {
  const runtime = startRuntime({ doc: document, allowed: null, post: (message) => void chrome.runtime.sendMessage({ ask: Ask.FromPage, message }) });

  chrome.runtime.onMessage.addListener((request: Request, _sender: unknown, reply: (value: unknown) => void) => {
    if (request.ask !== Ask.Relay) {
      return false;
    }
    runtime.hear(request.message, FROM_PANEL);
    reply({ ok: true });

    return true;
  });
}

const host = window as unknown as Record<string, boolean>;
if (!host[GUARD]) {
  host[GUARD] = true;
  start();
}
