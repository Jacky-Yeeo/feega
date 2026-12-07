import { spawn as nodeSpawn } from "node:child_process"
import type { Spawn } from "./session"

export const spawnChild: Spawn = ([command, ...args], cwd) => {
  const proc = nodeSpawn(command, args, {
    cwd,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  })

  return {
    onOutput(cb) {
      proc.stdout?.setEncoding("utf8").on("data", cb)
      proc.stderr?.setEncoding("utf8").on("data", cb)
    },
    onExit(cb) {
      proc.on("exit", cb)
      proc.on("error", () => cb(null))
    },
    kill() {
      try {
        process.kill(-proc.pid!, "SIGTERM")
      } catch {
        proc.kill()
      }
    },
  }
}
