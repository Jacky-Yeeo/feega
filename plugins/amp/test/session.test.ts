import { expect, test } from "bun:test"
import { createSession, type Child, type Spawn } from "../src/session"

function fakeSpawn() {
  const children: (Child & { emit(text: string): void; exit(code: number): void; killed: number; cwd: string; args: string[] })[] = []
  const spawn: Spawn = (args, cwd) => {
    let out: (chunk: string) => void = () => {}
    let done: (code: number | null) => void = () => {}
    const child = {
      cwd,
      args,
      killed: 0,
      onOutput: (cb: (chunk: string) => void) => void (out = cb),
      onExit: (cb: (code: number | null) => void) => void (done = cb),
      kill() {
        child.killed++
        done(null)
      },
      emit: (text: string) => out(text),
      exit: (code: number) => done(code),
    }
    children.push(child)
    return child
  }
  return { spawn, children }
}

const READY = "feega: editor ready on http://127.0.0.1:5392/  (Ctrl+C to stop)\n"

test("start runs npx feega@latest in the directory and resolves with the URL", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const started = session.start("/app")
  children[0].emit("feega: starting its dev server…\n")
  children[0].emit(READY)
  expect(await started).toEqual({ url: "http://127.0.0.1:5392/", running: false })
  expect(children[0].cwd).toBe("/app")
  expect(children[0].args).toEqual(["npx", "feega@latest", "--no-open"])
})

test("the URL can arrive split across chunks", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const started = session.start("/app")
  children[0].emit("feega: editor ready on http://127.0.0")
  children[0].emit(".1:5392/  (Ctrl+C to stop)\n")
  expect((await started).url).toBe("http://127.0.0.1:5392/")
})

test("a second start in the same directory reuses the running editor", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const first = session.start("/app")
  children[0].emit(READY)
  await first
  expect(await session.start("/app")).toEqual({ url: "http://127.0.0.1:5392/", running: true })
  expect(children).toHaveLength(1)
})

test("stop kills the process and reports it", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const started = session.start("/app")
  children[0].emit(READY)
  await started
  expect(session.stop("/app")).toBe(true)
  expect(children[0].killed).toBe(1)
  expect(session.stop("/app")).toBe(false)
})

test("start after stop launches a fresh process", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const first = session.start("/app")
  children[0].emit(READY)
  await first
  session.stop("/app")
  const second = session.start("/app")
  children[1].emit(READY)
  expect((await second).running).toBe(false)
})

test("start fails with the output tail when Feega exits early", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const started = session.start("/app")
  children[0].emit("feega: no dev server found\n")
  children[0].exit(1)
  await expect(started).rejects.toThrow("feega: no dev server found")
})

test("start times out, kills the process and forgets it", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 20 })
  await expect(session.start("/app")).rejects.toThrow("did not become ready")
  expect(children[0].killed).toBe(1)
  expect(session.stop("/app")).toBe(false)
})

test("stopAll kills every editor", async () => {
  const { spawn, children } = fakeSpawn()
  const session = createSession({ spawn, timeoutMs: 1000 })
  const a = session.start("/a")
  const b = session.start("/b")
  children[0].emit(READY)
  children[1].emit(READY)
  await Promise.all([a, b])
  session.stopAll()
  expect(children.map((c) => c.killed)).toEqual([1, 1])
})
