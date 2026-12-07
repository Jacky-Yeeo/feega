import { Manager, appOf as appFolderOf, lockfilesOf } from '../../../../packages/dev-run/src/run-plan';
import { APPS_LINE, appsOfLine, type AppChoice } from '../../../../packages/share-protocol/src/apps';
import { SHARE_FAILED, SHARE_LIVE } from '../../../../packages/share-protocol/src/live';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../../../inspect/src/sources';

export enum Stage {
  Installing = 'installing',
  Starting = 'starting',
  Ready = 'ready',
  ReadyNoApp = 'ready-no-app',
  Failed = 'failed'
}

export const STAGE_FILE = '/vercel/.feega-stage';
const BASELINE_FILE = '/vercel/.feega-baseline';
const GENERATED_DIRS = ['node_modules', '.git', '.next', '.svelte-kit', '.turbo', '.cache', '.vite', '.output', '.nuxt', 'dist', 'build', '.feega'];
const UNKNOWN_CHANGES = 1;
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
const APP_ENV = 'FEEGA_APP';
const APP_FILE = '/vercel/.feega-app';
const ENV_REPORT = '/vercel/.feega-env';
const ENV_EXAMPLES = ['.env.example', '.env.sample', '.env.template', '.env.dist'];
const MAX_ENV_REPORT_BYTES = 400;
const ENV_SEARCH_DEPTH = 5;
const STOP_WAIT_HALF_SECONDS = 20;
export const BROWSERS_DIR = '/vercel/browsers';
const BROWSERS_ENV = 'PLAYWRIGHT_BROWSERS_PATH';
const PLAYWRIGHT = 'playwright-core@1.65.2';
const BROWSER_PACKAGES = ['libglib2.0-0t64', 'libnspr4', 'libnss3', 'libatk1.0-0t64', 'libatk-bridge2.0-0t64', 'libdbus-1-3', 'libx11-6', 'libxcomposite1', 'libxdamage1', 'libxext6', 'libxfixes3', 'libxrandr2', 'libgbm1', 'libxcb1', 'libxkbcommon0', 'libasound2t64', 'libatspi2.0-0t64', 'fontconfig', 'fonts-liberation', 'fonts-noto-color-emoji'];
const NATIVE_BUILD_PACKAGES = ['python3', 'make', 'g++'];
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

const NOT_A_REASON = ['feega: editing', 'feega: starting its dev server', 'feega: editor ready', SHARE_LIVE, 'feega: Installing dependencies', 'feega: dependencies installed', 'feega: still installing', 'feega: preview of', APPS_LINE];

const REPO = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/;
const SHA = /^[0-9a-f]{6,64}$/;
const HOST_PACKAGE = /^(feega@[0-9A-Za-z.-]+|\/vercel\/[A-Za-z0-9._-]+\.tgz)$/;

const PINNED_HOST = /^feega@[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$/;

const STAGES: readonly string[] = Object.values(Stage);

export type Bootstrap = { repo: string; sha: string; hostPackage: string; appDir?: string | null };

export type Failure = { stage: string; reason: string };

export type AppStatus = { state: 'up' | 'down' | 'starting'; reason: string | null; apps: AppChoice[]; env: string[] };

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

export function browserInstall(): string {
  return [
    `PLAYWRIGHT_BROWSERS_PATH=${BROWSERS_DIR} npx --yes ${PLAYWRIGHT} install chromium-headless-shell`,
    `rm -rf ${BROWSERS_DIR}/ffmpeg-*`,
    'sudo -n apt-get update -qq',
    `sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends ${[...BROWSER_PACKAGES, ...NATIVE_BUILD_PACKAGES].join(' ')}`,
    'sudo -n apt-get clean',
    'sudo -n rm -rf /var/lib/apt/lists/*'
  ].join('\n');
}

export function baseSetupScript(hostPackage: string): string {
  const pack = plain(PINNED_HOST, hostPackage, 'host package');

  return ['set -e', `mkdir -p ${HOST_DIR}`, hostInstall(pack), 'npm i -g bun', 'corepack enable', browserInstall()].join('\n');
}

const ROOT_CHOICE = '.';

export function chosenAppOf(raw: string): string | null {
  return raw.trim() === ROOT_CHOICE ? '' : appFolderOf(raw);
}

function appExport(appDir: string | null): string[] {
  if (appDir === null) {
    return [`if [ -s ${APP_FILE} ]; then export ${APP_ENV}="$(cat ${APP_FILE})"; fi`];
  }
  if (appDir === '') {
    return [`: > ${APP_FILE}`, `unset ${APP_ENV}`];
  }
  const folder = appFolderOf(appDir);
  if (!folder || folder !== appDir) {
    throw new Error(`bootstrap: app folder is not plain: ${appDir}`);
  }

  return [`echo ${folder} > ${APP_FILE}`, `export ${APP_ENV}=${folder}`];
}

export function hostScript(appDir: string | null = null): string {
  return [
    `if [ -f ${HOST_PID} ] && kill -0 "$(cat ${HOST_PID})" 2>/dev/null; then exit 0; fi`,
    `cd ${APP_DIR}`,
    `export ${NO_UPDATE_ENV}=1`,
    `export ${BROWSERS_ENV}=${BROWSERS_DIR}`,
    ...appExport(appDir),
    `nohup node ${HOST_ENTRY} ${APP_DIR} --no-open --port ${EDITOR_PORT} > ${HOST_LOG} 2>&1 &`,
    `echo $! > ${HOST_PID}`
  ].join('\n');
}

export function hostRestart(appDir: string | null): string {
  return [
    `rm -f ${HOST_LOG}`,
    `if [ -f ${HOST_PID} ]; then`,
    `  kill "$(cat ${HOST_PID})" 2>/dev/null || true`,
    `  for i in $(seq 1 ${STOP_WAIT_HALF_SECONDS}); do kill -0 "$(cat ${HOST_PID})" 2>/dev/null || break; sleep 0.5; done`,
    `  kill -9 "$(cat ${HOST_PID})" 2>/dev/null || true`,
    '  true',
    'fi',
    `rm -f ${HOST_PID}`,
    hostScript(appDir)
  ].join('\n');
}

export function seedEnv(): string {
  const names = ENV_EXAMPLES.map((name) => `-name '${name}'`).join(' -o ');
  const empty = "grep -E \"^[A-Za-z_][A-Za-z0-9_]*=(\\\"\\\"|'')?[[:space:]]*(#.*)?\\$\" \"$dir/.env\" | cut -d= -f1 >> " + ENV_REPORT + ' || true';

  return [
    `: > ${ENV_REPORT}`,
    `find . -maxdepth ${ENV_SEARCH_DEPTH} -type f \\( ${names} \\) -not -path '*/node_modules/*' -not -path './.git/*' | while read -r file; do`,
    '  dir=$(dirname "$file")',
    '  if [ ! -e "$dir/.env" ] && [ ! -e "$dir/.env.local" ]; then',
    '    cp "$file" "$dir/.env"',
    `    ${empty}`,
    '  fi',
    'done',
    `sort -u ${ENV_REPORT} -o ${ENV_REPORT}`
  ].join('\n');
}

export function bunInstall(): string {
  const lockfiles = lockfilesOf(Manager.Bun).map((file) => `[ -f ${file} ]`).join(' || ');

  return `command -v bun > /dev/null || if ${lockfiles} || grep -q '"packageManager"[[:space:]]*:[[:space:]]*"bun' package.json 2>/dev/null; then npm i -g bun; fi`;
}

export function bootstrapScript({ repo, sha, hostPackage, appDir = null }: Bootstrap): string {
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
    seedEnv(),
    'git init -q',
    `git remote add origin https://github.com/${name}.git`,
    `step ${Step.Host}`,
    'wait $HOST_JOB',
    'corepack enable',
    bunInstall(),
    `touch ${BASELINE_FILE}`,
    `echo ${Stage.Starting} > ${STAGE_FILE}`,
    `step ${Step.Start}`,
    hostScript(appDir),
    `for i in $(seq 1 ${READY_WAIT_SECONDS}); do grep -q '${SHARE_LIVE}' ${HOST_LOG} && break; kill -0 "$(cat ${HOST_PID})" 2>/dev/null || break; sleep 1; done`,
    `if ! grep -q '${SHARE_LIVE}' ${HOST_LOG}; then if kill -0 "$(cat ${HOST_PID})" 2>/dev/null; then WHY=${Step.Share}; else WHY=${Step.Start}; fi; echo "${FAILED_PREFIX}$WHY:$(host_line)" > ${STAGE_FILE}; exit 1; fi`,
    `${readyStage()} > ${STAGE_FILE}`
  ].join('\n');
}

const APP_PROBE = 'app_state';
const DOWN_PREFIX = 'down:';
const APPS_PREFIX = 'apps:';
const ENV_PREFIX = 'env:';
const STARTING = 'starting';
const APP_STARTED = 'feega: started the dev server|feega: attached to a dev server';
const NO_APP_REASON = 'The app did not start';
const NOT_ANSWERING = 'The app is not answering';

export function appProbe(): string {
  const skipped = NOT_A_REASON.map((line) => `-e '${line}'`).join(' ');

  return [
    `${APP_PROBE}() {`,
    `  if ! grep -q '${SHARE_LIVE}' ${HOST_LOG} 2>/dev/null; then echo ${STARTING}; return; fi`,
    `  local line=$(${NO_COLOR} ${HOST_LOG} 2>/dev/null | grep -E '${APP_STARTED}' | tail -n 1)`,
    '  if [ -n "$line" ]; then',
    "    local port=$(echo \"$line\" | grep -o 'app on http://[^ ]*' | grep -oE '[0-9]+/?$' | tr -d / | head -n 1)",
    '    if [ -n "$port" ] && ! (exec 3<>/dev/tcp/127.0.0.1/$port) 2>/dev/null; then',
    `      echo "${DOWN_PREFIX}${NOT_ANSWERING}"; return`,
    '    fi',
    '    echo up; return',
    '  fi',
    `  local why=$(${NO_COLOR} ${HOST_LOG} 2>/dev/null | grep '^feega:' | grep -v -F ${skipped} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS})`,
    `  local env=$(head -c ${MAX_ENV_REPORT_BYTES} ${ENV_REPORT} 2>/dev/null | tr '\\n' ',' | sed 's/,$//')`,
    `  local apps=$(${NO_COLOR} ${HOST_LOG} 2>/dev/null | grep -F '${APPS_LINE}' | tail -n 1 | sed 's/^${APPS_LINE} *//' | tr -d '\\r')`,
    `  echo "${DOWN_PREFIX}\${why:-${NO_APP_REASON}}"`,
    `  if [ -n "$apps" ]; then echo "${APPS_PREFIX}$apps"; fi`,
    `  if [ -n "$env" ]; then echo "${ENV_PREFIX}$env"; fi`,
    '}',
    APP_PROBE
  ].join('\n');
}

function readyStage(): string {
  return `if [ "$(${appProbe()})" = up ]; then echo ${Stage.Ready}; else echo ${Stage.ReadyNoApp}; fi`;
}

export function appOf(output: string): AppStatus | null {
  const [first, ...rest] = output.trim().split('\n');
  if (first === 'up' || first === STARTING) {
    return { state: first, reason: null, apps: [], env: [] };
  }
  if (!first.startsWith(DOWN_PREFIX)) {
    return null;
  }

  const valueOf = (prefix: string) => rest.find((line) => line.startsWith(prefix))?.slice(prefix.length) ?? '';

  return { state: 'down', reason: first.slice(DOWN_PREFIX.length) || null, apps: appsOfLine(`${APPS_LINE} ${valueOf(APPS_PREFIX)}`), env: valueOf(ENV_PREFIX).split(',').filter(Boolean) };
}

export function changesProbe(): string {
  const pruned = GENERATED_DIRS.map((dir) => `-name '${dir}'`).join(' -o ');

  return [
    `[ -f ${BASELINE_FILE} ] || { echo ${UNKNOWN_CHANGES}; exit 0; }`,
    `find ${APP_DIR} \\( ${pruned} \\) -prune -o -type f -newer ${BASELINE_FILE} -print | wc -l`
  ].join('\n');
}

export function wakeProbe(): string {
  const failed = `${FAILED_PREFIX}${Step.Share}:`;

  return [
    `if grep -q '${SHARE_LIVE}' ${HOST_LOG} && kill -0 "$(cat ${HOST_PID} 2>/dev/null)" 2>/dev/null; then ${readyStage()}`,
    `elif grep -q '${SHARE_FAILED}' ${HOST_LOG}; then echo "${failed}$(grep -h '${SHARE_FAILED}' ${HOST_LOG} | ${NO_COLOR} | tail -n 1 | tr -d '\\r' | cut -c1-${LAST_LINE_CHARS})"`,
    `else echo ${Stage.Starting}; fi`
  ].join('\n');
}

export function hostUpgradeScript(hostPackage: string): string {
  const pack = plain(PINNED_HOST, hostPackage, 'host package');

  return ['set -e', `mkdir -p ${HOST_DIR}`, hostInstall(pack)].join('\n');
}

export function hostEnv({ sid, hostToken, url, expiresAt, project }: HostShare): Record<string, string> {
  return { FEEGA_SHARE_SID: sid, FEEGA_SHARE_HOST_TOKEN: hostToken, FEEGA_SHARE_URL: url, FEEGA_SHARE_EXPIRES_AT: expiresAt, FEEGA_CLOUD_PROJECT: project, [HOST_ENV]: CLOUD_SANDBOX_HOST };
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
