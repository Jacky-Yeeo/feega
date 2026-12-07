import type { PluginAPI } from "@ampcode/plugin"
import { createSession, type Spawn } from "./session"

const READY_TIMEOUT_MS = 120_000
const SKILL_PATH = "skills/feega"
const CATEGORY = "Feega"

export async function register(amp: PluginAPI, spawn: Spawn) {
  const session = createSession({ spawn, timeoutMs: READY_TIMEOUT_MS })

  function workspace(): string | null {
    const root = amp.system.workspaceRoot
    return root ? amp.helpers.filePathFromURI(root) : null
  }

  amp.registerCommand("start", { title: "Start", category: CATEGORY }, async (ctx) => {
    const dir = workspace()
    if (!dir) {
      await ctx.ui.notify("Open a workspace first")
      return
    }

    try {
      const { url, running } = await session.start(dir)
      await ctx.ui.notify(`Feega is ${running ? "already running" : "ready"}: ${url}`)
    } catch (error) {
      await ctx.ui.notify(`Feega failed: ${(error as Error).message}`)
    }
  })

  amp.registerCommand("stop", { title: "Stop", category: CATEGORY }, async (ctx) => {
    const dir = workspace()
    const stopped = dir !== null && session.stop(dir)
    await ctx.ui.notify(stopped ? "Feega stopped" : "Feega is not running")
  })

  amp.onDispose(session.stopAll)
  await amp.registerSkill({ path: SKILL_PATH })
}
