export const START_COMMAND = 'FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx feega@latest'
export const TERMINAL_TITLE = 'Feega'
export const STATE_KEY = 'session'

export const Phase = Object.freeze({
  Idle: 'idle',
  Starting: 'starting',
  Running: 'running'
})

const EDITOR_READY = /editor ready on (http:\/\/\S+)/
const OPEN_FEEGA = /Open Feega\s*(?:→|->)\s*(http:\/\/\S+)/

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
