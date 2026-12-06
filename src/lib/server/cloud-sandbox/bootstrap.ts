import { Manager, lockfilesOf } from '../../../../packages/dev-run/src/run-plan';
import { SHARE_FAILED, SHARE_LIVE } from '../../../../packages/share-protocol/src/live';

export enum Stage {
  Installing = 'installing',
  Starting = 'starting',
  Ready = 'ready',
  Failed = 'failed'
}

export const STAGE_FILE = '/vercel/.feega-stage';
export const HOST_TARBALL = '/vercel/feega-host.tgz';

const APP_DIR = '/vercel/app';
const HOST_DIR = '/vercel/feegahost';
const HOST_MARK = `${HOST_DIR}/.package`;
const HOST_ENTRY = `${HOST_DIR}/node_modules/feega/cli.cjs`;
const HOST_PID = '/vercel/feega.pid';
const HOST_LOG = '/vercel/feega.log';
const BOOT_LOG = '/vercel/boot.log';
const REPO_ARCHIVE = '/vercel/repo.tgz';
export { SHARE_LIVE };
const NO_UPDATE_ENV = 'FEEGA_NO_UPDATE';
const EDITOR_PORT = 4701;
const READY_WAIT_SECONDS = 300;

const FAILED_PREFIX = `${Stage.Failed}:`;
const STAGE_BOOTSTRAP = 'bootstrap';
const LAST_LINE_CHARS = 300;
const NO_COLOR = "sed 's/\\x1b\\[[0-9;]*m//g'";

enum Step {
  Host = 'host',
  Tarball = 'tarball',
  Start = 'start',
  Share = 'share'
}

const NOT_A_REASON = ['feega: editing', 'feega: starting its dev server', 'feega: editor ready', SHARE_LIVE, 'feega: Installing dependencies', 'feega: dependencies installed', 'feega: still installing', 'feega: preview of'];

const REPO = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/;
const SHA = /^[0-9a-f]{6,64}$/;
const HOST_PACKAGE = /^(feega@[0-9A-Za-z.-]+|\/vercel\/[A-Za-z0-9._-]+\.tgz)$/;

const PINNED_HOST = /^feega@[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$/;

const STAGES: readonly string[] = Object.values(Stage);

export type Bootstrap = { repo: string; sha: string; hostPackage: string };

export type Failure = { stage: string; reason: string };

export type AppStatus = { state: 'up' | 'down'; reason: string | null };

export type HostShare = { sid: string; hostToken: string; url: string; expiresAt: string; project: string };

function plain(pattern: RegExp, value: string, what: string): string {
  if (!pattern.test(value)) {
    throw new Error(`bootstrap: ${what} is not plain: ${value}`);
  }

  return value;
}

export function hostInstall(pack: string): string {
  return `if [ "$(cat ${HOST_MARK} 2>/dev/null)" != "${pack}" ]; then npm install --prefix ${HOST_DIR} --no-audit --no-fund --loglevel=error ${pack} && echo "${pack}" > ${HOST_MARK}; fi`;
}

export function baseSetupScript(hostPackage: string): string {
  const pack = plain(PINNED_HOST, hostPackage, 'host package');

  return ['set -e', `mkdir -p ${HOST_DIR}`, hostInstall(pack), 'npm i -g bun', 'corepack enable'].join('\n');
}

export function hostScript(): string {
  return [
    `if [ -f ${HOST_PID} ] && kill -0 "$(cat ${HOST_PID})" 2>/dev/null; then exit 0; fi`,
    `cd ${APP_DIR}`,
    `export ${NO_UPDATE_ENV}=1`,
    `nohup node ${HOST_ENTRY} ${APP_DIR} --no-open --port ${EDITOR_PORT} > ${HOST_LOG} 2>&1 &`,
    `echo $! > ${HOST_PID}`
  ].join('\n');
}

export function bunInstall(): string {
  const lockfiles = lockfilesOf(Manager.Bun).map((file) => `[ -f ${file} ]`).join(' || ');

  return `command -v bun > /dev/null || if ${lockfiles} || grep -q '"packageManager"[[:space:]]*:[[:space:]]*"bun' package.json 2>/dev/null; then npm i -g bun; fi`;
}

export function bootstrapScript({ repo, sha, hostPackage }: Bootstrap): string {
  const name = plain(REPO, repo, 'repo');
  const commit = plain(SHA, sha, 'sha');
  const pack = plain(HOST_PACKAGE, hostPackage, 'host package');

  return [
    'set -e',
    `exec >> ${BOOT_LOG} 2>&1`,
    `last_error() { grep -v '^[[:space:]]*$' ${BOOT_LOG} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS}; }`,
    `host_line() { { grep -h 'feega:' ${HOST_LOG} || tail -n 3 ${HOST_LOG}; } 2>/dev/null | ${NO_COLOR} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS}; }`,
    'step() { STEP=$1; echo "boot: $1"; }',
    `trap 'echo "${FAILED_PREFIX}$STEP:$(last_error)" > ${STAGE_FILE}' ERR`,
    `echo ${Stage.Installing} > ${STAGE_FILE}`,
    `mkdir -p ${APP_DIR} ${HOST_DIR}`,
    `( ${hostInstall(pack)} ) &`,
    'HOST_JOB=$!',
    `step ${Step.Tarball}`,
    `cd ${APP_DIR}`,
    `curl -fsSL -o ${REPO_ARCHIVE} https://api.github.com/repos/${name}/tarball/${commit}`,
    `tar xzf ${REPO_ARCHIVE} --strip-components=1`,
    `rm -f ${REPO_ARCHIVE}`,
    'git init -q',
    `git remote add origin https://github.com/${name}.git`,
    `step ${Step.Host}`,
    'wait $HOST_JOB',
    'corepack enable',
    bunInstall(),
    `echo ${Stage.Starting} > ${STAGE_FILE}`,
    `step ${Step.Start}`,
    hostScript(),
    `for i in $(seq 1 ${READY_WAIT_SECONDS}); do grep -q '${SHARE_LIVE}' ${HOST_LOG} && break; kill -0 "$(cat ${HOST_PID})" 2>/dev/null || break; sleep 1; done`,
    `if ! grep -q '${SHARE_LIVE}' ${HOST_LOG}; then if kill -0 "$(cat ${HOST_PID})" 2>/dev/null; then WHY=${Step.Share}; else WHY=${Step.Start}; fi; echo "${FAILED_PREFIX}$WHY:$(host_line)" > ${STAGE_FILE}; exit 1; fi`,
    `echo ${Stage.Ready} > ${STAGE_FILE}`
  ].join('\n');
}

const APP_PROBE = 'app_state';
const DOWN_PREFIX = 'down:';
const APP_STARTED = 'feega: started the dev server|feega: attached to a dev server';
const NO_APP_REASON = 'The app did not start';
const NOT_ANSWERING = 'The app is not answering';

export function appProbe(): string {
  const skipped = NOT_A_REASON.map((line) => `-e '${line}'`).join(' ');

  return [
    `${APP_PROBE}() {`,
    `  local line=$(${NO_COLOR} ${HOST_LOG} 2>/dev/null | grep -E '${APP_STARTED}' | tail -n 1)`,
    '  if [ -n "$line" ]; then',
    "    local port=$(echo \"$line\" | grep -o 'app on http://[^ ]*' | grep -o '[0-9]*$' | head -n 1)",
    '    if [ -n "$port" ] && ! (exec 3<>/dev/tcp/127.0.0.1/$port) 2>/dev/null; then',
    `      echo "${DOWN_PREFIX}${NOT_ANSWERING}"; return`,
    '    fi',
    '    echo up; return',
    '  fi',
    `  local why=$(${NO_COLOR} ${HOST_LOG} 2>/dev/null | grep '^feega:' | grep -v -F ${skipped} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS})`,
    `  echo "${DOWN_PREFIX}\${why:-${NO_APP_REASON}}"`,
    '}',
    APP_PROBE
  ].join('\n');
}

export function appOf(output: string): AppStatus | null {
  const text = output.trim();
  if (text === 'up') {
    return { state: 'up', reason: null };
  }

  return text.startsWith(DOWN_PREFIX) ? { state: 'down', reason: text.slice(DOWN_PREFIX.length) || null } : null;
}

export function wakeProbe(): string {
  const failed = `${FAILED_PREFIX}${Step.Share}:`;

  return [
    `if grep -q '${SHARE_LIVE}' ${HOST_LOG}; then echo ${Stage.Ready}`,
    `elif grep -q '${SHARE_FAILED}' ${HOST_LOG}; then echo "${failed}$(grep -h '${SHARE_FAILED}' ${HOST_LOG} | ${NO_COLOR} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS})"`,
    `else echo ${Stage.Starting}; fi`
  ].join('\n');
}

export function hostUpgradeScript(hostPackage: string): string {
  const pack = plain(PINNED_HOST, hostPackage, 'host package');

  return ['set -e', `mkdir -p ${HOST_DIR}`, hostInstall(pack)].join('\n');
}

export function hostEnv({ sid, hostToken, url, expiresAt, project }: HostShare): Record<string, string> {
  return { FEEGA_SHARE_SID: sid, FEEGA_SHARE_HOST_TOKEN: hostToken, FEEGA_SHARE_URL: url, FEEGA_SHARE_EXPIRES_AT: expiresAt, FEEGA_CLOUD_PROJECT: project };
}

export function failureOf(output: string): Failure | null {
  const text = output.trim();
  if (text === Stage.Failed) {
    return { stage: STAGE_BOOTSTRAP, reason: '' };
  }

  return text.startsWith(FAILED_PREFIX) ? parseFailure(text.slice(FAILED_PREFIX.length)) : null;
}

export function parseFailure(stored: string): Failure {
  const at = stored.indexOf(':');

  return at < 0 ? { stage: stored, reason: '' } : { stage: stored.slice(0, at), reason: stored.slice(at + 1) };
}

export const storeFailure = ({ stage, reason }: Failure): string => (reason ? `${stage}:${reason}` : stage);

export function stageOf(output: string): Stage | null {
  const text = output.trim();
  if (failureOf(text)) {
    return Stage.Failed;
  }

  return STAGES.includes(text) ? (text as Stage) : null;
}
