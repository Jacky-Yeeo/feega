import type { Child, Spawn } from "../src/session"

export const READY_LINE = "feega: editor ready on http://127.0.0.1:5392/  (Ctrl+C to stop)\n"

export function fakeSpawn() {
  const calls: { args: string[]; cwd: string; kills: number }[] = []
  const spawn: Spawn = (args, cwd) => {
    const call = { args, cwd, kills: 0 }
    calls.push(call)
    let done: (code: number | null) => void = () => {}
    const child: Child = {
      onOutput: (cb) => cb(READY_LINE),
      onExit: (cb) => void (done = cb),
      kill: () => {
        call.kills++
        done(null)
      },
    }
    return child
  }
  return { spawn, calls }
}
