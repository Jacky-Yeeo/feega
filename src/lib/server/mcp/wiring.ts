import { randomUUID } from 'node:crypto';
import { LONGEST_ASK_MS } from '../../../../packages/share-protocol/src/ask';
import { env } from '$env/dynamic/private';
import { cloudSecret, realtimeOf, roomJwtSecret } from '$lib/server/cloud-vm/config';
import { roomGate } from '$lib/server/cloud-vm/room-gate';
import { roomTokenMinter } from '$lib/server/cloud-vm/room-token';
import { installUrlOf } from '$lib/server/cloud-vm/github';
import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
import { cloudAsker } from './cloud-ask';
import { realtimeJoin } from './cloud-line';
import { githubAppIdOf, githubAppRepo } from './github-repo';
import { liveOf } from './live';
import { Surface } from './ports';
import { relayAsker } from './relay-ask';
import { relayKey } from '$lib/server/cloud/relay-key';
import type { McpDeps } from './http';
import { githubVault } from '$lib/server/repos/github-connections';
import { dbOAuthStore } from './oauth-db';
import { cloudPortOf } from './cloud-port';
import { mcpSessionRow } from '$lib/server/telemetry/mcp-session';
import { dbSink } from '$lib/server/telemetry/usage-db';
import { dbAccountOf, dbAllowanceOf, dbCloudFacts, dbEditOrgIds, dbOrgIds, dbPlaces, dbProjectName, dbProjects } from './ports-db';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { openSandbox, statusOf, switchApp } from '$lib/server/cloud-sandbox/service';
import { dbAudit } from './audit-db';
import { githubOf } from './github-hub';
import { sandboxPortOf } from './sandbox-port';

const APP_ORIGIN = 'https://oh.feega.app';
const DEFAULT_RELAY = 'https://relay.feega.link';
const ANSWER_MARGIN_MS = 5000;

export function mcpDeps(): McpDeps {
  const cloud = cloudPortOf({ origin: APP_ORIGIN, factsOf: dbCloudFacts });

  return {
    store: dbOAuthStore,
    now: Date.now,
    orgIdsOf: dbOrgIds,
    editOrgIdsOf: dbEditOrgIds,
    sessions: (source) => dbSink([mcpSessionRow(source)]),
    ports: {
      projects: dbProjects,
      cloud,
      sandbox: sandboxPortOf({ engine: sandboxDeps, cloud, account: dbAccountOf, allowance: dbAllowanceOf, nameOf: dbProjectName, github: githubOf, statusOf, openSandbox, switchApp }),
      clock: { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
      audit: dbAudit,
      live: liveOf({
        places: dbPlaces,
        askers: {
          [Surface.Relay]: relayAsker({ secret: relayKey(), base: env.RELAY_HTTP_URL || DEFAULT_RELAY, send: fetch, now: Date.now }),
          [Surface.Cloud]: cloudAsker({
            join: (room) => realtimeJoin({ secret: cloudSecret(), realtime: realtimeOf(), mint: roomTokenMinter(roomJwtSecret()), gate: roomGate, now: Date.now })(room),
            newId: randomUUID,
            timeoutMs: LONGEST_ASK_MS + ANSWER_MARGIN_MS
          })
        }
      }),
      repo: githubAppRepo({
        appId: githubAppIdOf(env),
        privateKey: env.GITHUB_APP_PRIVATE_KEY ?? '',
        installUrl: installUrlOf(env.GITHUB_APP_SLUG ?? ''),
        settingsUrl: `${APP_ORIGIN}${GITHUB_SETTINGS_PATH}`,
        installationsOf: (userId) => githubVault().installationIdsOf(userId)
      })
    }
  };
}
