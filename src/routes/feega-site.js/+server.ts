import type { RequestHandler } from './$types';
import runtime from 'virtual:site-overlay-runtime';

const DAY_S = 86_400;

export const GET: RequestHandler = () =>
  new Response(runtime, {
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': `public, max-age=${DAY_S}`, 'cross-origin-resource-policy': 'cross-origin' }
  });
