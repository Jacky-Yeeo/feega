import { createSession, type Spawn } from "./session"

export const READY_TIMEOUT_MS = 120_000

export const START_DESCRIPTION =
  "Start the Feega visual editor for this project (runs npx feega@latest). Returns the editor URL to give the user."
export const STOP_DESCRIPTION = "Stop the Feega editor and the dev server it started for this project."

export function createTools(spawn: Spawn) {
  const session = createSession({ spawn, timeoutMs: READY_TIMEOUT_MS })

  return {
    async start(dir: string) {
      const { url, running } = await session.start(dir)
      const state = running ? "already running" : "ready"
      return `Feega editor ${state} at ${url}. Tell the user to open it. Stop it with feega_stop.`
    },
    async stop(dir: string) {
      return session.stop(dir) ? "Feega stopped." : "Feega is not running."
    },
    dispose: () => session.stopAll(),
  }
}
