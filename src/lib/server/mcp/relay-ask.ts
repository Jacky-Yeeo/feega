import { AGENT_RULES, UNKNOWN_QUESTION, answeredOf } from '../../../../packages/share-protocol/src/ask';
import { Audience, signToken, type RelayKey } from '$lib/server/cloud/token';
import { ToolRefusal, type Asker } from './ports';

export type RelayAskDeps = { secret: RelayKey | null; base: string; send: typeof fetch; now: () => number };

enum Http {
  BadRequest = 400,
  Unavailable = 503,
  GatewayTimeout = 504
}

export const UPDATE_HOST = 'This project runs an older Feega host. Update the host, then try again.';

const TOKEN_TTL_S = 60;
const MS_PER_S = 1000;
const ASK_PATH = '/ask';
const JSON_HEADER = { 'content-type': 'application/json' };

const REFUSALS: Record<number, string> = {
  [Http.Unavailable]: 'The host of the live link is offline.',
  [Http.GatewayTimeout]: 'The host of the live link did not answer in time.'
};

export function relayAsker({ secret, base, send, now }: RelayAskDeps): Asker {
  return async ({ project, caller, kind, place, args }) => {
    if (!secret || !place.session) {
      throw new ToolRefusal('The relay is not configured on this server.');
    }

    const exp = Math.floor(now() / MS_PER_S) + TOKEN_TTL_S;
    const token = await signToken({ sid: place.session, role: 'agent', sub: caller.userId, org: project.orgId, exp, ask: kind, aud: Audience.Agent, lvl: AGENT_RULES[kind].level }, secret);
    const response = await send(`${base}${ASK_PATH}?${new URLSearchParams({ kind })}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, ...(args && JSON_HEADER) }, ...(args && { body: JSON.stringify(args) }) });
    if (!response.ok) {
      const unknown = response.status === Http.BadRequest && (await response.text()) === UNKNOWN_QUESTION;
      throw new ToolRefusal(unknown ? UPDATE_HOST : (REFUSALS[response.status] ?? `The relay refused the question (${response.status}).`));
    }

    const answered = answeredOf(await response.json());
    if (answered.error === UNKNOWN_QUESTION) {
      throw new ToolRefusal(UPDATE_HOST);
    }

    return answered;
  };
}
