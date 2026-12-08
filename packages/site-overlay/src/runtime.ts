import { startRuntime } from './runtime-core';

const scriptSource = (document.currentScript as HTMLScriptElement | null)?.src;
const studioOrigins = scriptSource ? [new URL(scriptSource).origin] : [];
const framed = window.parent !== window;

function start() {
  const runtime = startRuntime({ doc: document, allowed: studioOrigins, post: (message, origin) => parent.postMessage(message, origin) });
  window.addEventListener('message', ({ source, data, origin }) => source === parent && runtime.hear(data, origin));

  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || event.defaultPrevented || link.origin !== location.origin) {
        return;
      }
      event.preventDefault();
      runtime.navigate(link.pathname);
    },
    false
  );
}

if (framed) {
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
}
