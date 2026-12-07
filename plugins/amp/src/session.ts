import { editorUrl } from "./url"

const TAIL_CHARS = 400

export type Child = {
  onOutput(cb: (chunk: string) => void): void
  onExit(cb: (code: number | null) => void): void
  kill(): void
}

export type Spawn = (args: string[], cwd: string) => Child

type Options = { spawn: Spawn; timeoutMs: number }
type Started = { url: string; running: boolean }
type Entry = { child: Child; ready: Promise<string> }

export const FEEGA_ARGS = ["npx", "feega@latest", "--no-open"]

export function createSession({ spawn, timeoutMs }: Options) {
  const entries = new Map<string, Entry>()

  function launch(dir: string): Entry {
    const child = spawn(FEEGA_ARGS, dir)
    let output = ""

    const ready = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Feega did not become ready in ${timeoutMs / 1000}s`))
        forget(dir, child)
      }, timeoutMs)

      child.onOutput((chunk) => {
        output += chunk
        const url = editorUrl(output)
        if (!url) {
          return
        }
        clearTimeout(timer)
        resolve(url)
      })

      child.onExit(() => {
        clearTimeout(timer)
        forget(dir, child)
        reject(new Error(`Feega exited before it was ready:\n${output.trim().slice(-TAIL_CHARS)}`))
      })
    })
    ready.catch(() => {})

    return { child, ready }
  }

  function forget(dir: string, child: Child) {
    if (entries.get(dir)?.child !== child) {
      return
    }
    entries.delete(dir)
    child.kill()
  }

  async function start(dir: string): Promise<Started> {
    const existing = entries.get(dir)
    if (existing) {
      return { url: await existing.ready, running: true }
    }

    const entry = launch(dir)
    entries.set(dir, entry)
    return { url: await entry.ready, running: false }
  }

  function stop(dir: string): boolean {
    const entry = entries.get(dir)
    if (!entry) {
      return false
    }
    entries.delete(dir)
    entry.child.kill()
    return true
  }

  function stopAll() {
    for (const dir of [...entries.keys()]) {
      stop(dir)
    }
  }

  return { start, stop, stopAll }
}
