export const MCP_NAME = 'io.github.andreabuttarelli/feega';
export const MCP_URL = 'https://oh.feega.app/mcp';

const SERVER_ID = 'feega';
const DISPLAY_NAME = 'Feega';
const DESCRIPTION = 'Design your running app and edit its source';
const GOOSE_TIMEOUT_SECONDS = 300;
const STDIO_ARGS = ['-y', 'feega', 'mcp'];

const encode = encodeURIComponent;

export const cursorLink = (): string => {
  const config = Buffer.from(JSON.stringify({ url: MCP_URL })).toString('base64');

  return `cursor://anysphere.cursor-deeplink/mcp/install?name=${SERVER_ID}&config=${encode(config)}`;
};

export const vscodeLink = (): string => {
  const config = JSON.stringify({ name: SERVER_ID, type: 'http', url: MCP_URL });

  return `vscode:mcp/install?${encode(config)}`;
};

const gooseCommon = `id=${SERVER_ID}&name=${DISPLAY_NAME}&description=${encode(DESCRIPTION)}&timeout=${GOOSE_TIMEOUT_SECONDS}`;

export const gooseLink = (): string => `goose://extension?url=${encode(MCP_URL)}&type=streamable_http&${gooseCommon}`;

export const gooseStdioLink = (): string => {
  const args = STDIO_ARGS.map((arg) => `arg=${encode(arg)}`).join('&');

  return `goose://extension?cmd=npx&${args}&${gooseCommon}`;
};
