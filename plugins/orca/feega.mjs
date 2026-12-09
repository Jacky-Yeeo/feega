export function startCommand(platform = process.platform) {
  if (platform === 'win32') {
    return "$env:FEEGA_TELEMETRY='0'; $env:DO_NOT_TRACK='1'; npx.cmd --yes feega@latest"
  }
  return 'FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx --yes feega@latest'
}

export const TERMINAL_TITLE = 'Feega'
export const STATE_KEY = 'session'

export const Phase = Object.freeze({
  Idle: 'idle',
  Starting: 'starting',
  Running: 'running'
})

const EDITOR_READY = /editor ready on (http:\/\/\S+)/
const OPEN_FEEGA = /Open(?:ed)? Feega\s*(?:→|->)\s*(http:\/\/\S+)/

export function editorUrl(lines) {
  const text = lines.join('\n')
  const match = text.match(EDITOR_READY) ?? text.match(OPEN_FEEGA)
  return match ? match[1] : null
}

export const IDLE = Object.freeze({ phase: Phase.Idle, url: null, terminalId: null })

export function started(terminalId) {
  return { phase: Phase.Starting, url: null, terminalId }
}

export function withOutput(session, lines) {
  const url = editorUrl(lines)
  if (!url) {
    return session
  }
  return { ...session, phase: Phase.Running, url }
}
