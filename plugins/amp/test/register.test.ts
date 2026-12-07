import { expect, test } from "bun:test"
import { register } from "../src/register"
import { fakeSpawn } from "./fake-spawn"

type Handler = (ctx: unknown) => Promise<void>

function fakeAmp(root: string | null = "/proj") {
  const commands: Record<string, { options: { title: string; category?: string }; handler: Handler }> = {}
  const skills: { path: string }[] = []
  const disposers: (() => void | Promise<void>)[] = []
  const notes: string[] = []
  const amp = {
    system: { workspaceRoot: root },
    helpers: { filePathFromURI: (uri: string) => uri },
    registerCommand: (id: string, options: never, handler: Handler) => void (commands[id] = { options, handler }),
    registerSkill: async (definition: { path: string }) => void skills.push(definition),
    onDispose: (cb: () => void) => void disposers.push(cb),
  }
  const ctx = { ui: { notify: async (message: string) => void notes.push(message) } }
  return { amp: amp as never, ctx, commands, skills, disposers, notes }
}

test("registers the Feega: Start and Feega: Stop commands", async () => {
  const fake = fakeAmp()
  await register(fake.amp, fakeSpawn().spawn)
  expect(fake.commands.start.options).toMatchObject({ title: "Start", category: "Feega" })
  expect(fake.commands.stop.options).toMatchObject({ title: "Stop", category: "Feega" })
})

test("registers the bundled Feega skill", async () => {
  const fake = fakeAmp()
  await register(fake.amp, fakeSpawn().spawn)
  expect(fake.skills).toEqual([{ path: "skills/feega" }])
})

test("Start runs Feega in the workspace and notifies the URL", async () => {
  const fake = fakeAmp("/proj")
  const spawned = fakeSpawn()
  await register(fake.amp, spawned.spawn)
  await fake.commands.start.handler(fake.ctx)
  expect(spawned.calls[0]).toMatchObject({ cwd: "/proj", args: ["npx", "feega@latest", "--no-open"] })
  expect(fake.notes).toEqual(["Feega is ready: http://127.0.0.1:5392/"])
})

test("Start again says Feega already runs", async () => {
  const fake = fakeAmp()
  await register(fake.amp, fakeSpawn().spawn)
  await fake.commands.start.handler(fake.ctx)
  await fake.commands.start.handler(fake.ctx)
  expect(fake.notes[1]).toBe("Feega is already running: http://127.0.0.1:5392/")
})

test("Stop stops it and says so", async () => {
  const fake = fakeAmp()
  const spawned = fakeSpawn()
  await register(fake.amp, spawned.spawn)
  await fake.commands.start.handler(fake.ctx)
  await fake.commands.stop.handler(fake.ctx)
  expect(spawned.calls[0].kills).toBe(1)
  expect(fake.notes[1]).toBe("Feega stopped")
})

test("Stop without a running editor says so", async () => {
  const fake = fakeAmp()
  await register(fake.amp, fakeSpawn().spawn)
  await fake.commands.stop.handler(fake.ctx)
  expect(fake.notes).toEqual(["Feega is not running"])
})

test("Start without a workspace asks for one", async () => {
  const fake = fakeAmp(null)
  const spawned = fakeSpawn()
  await register(fake.amp, spawned.spawn)
  await fake.commands.start.handler(fake.ctx)
  expect(spawned.calls).toHaveLength(0)
  expect(fake.notes).toEqual(["Open a workspace first"])
})

test("Start reports a failure instead of throwing", async () => {
  const fake = fakeAmp()
  const failing = () => {
    throw new Error("spawn npx ENOENT")
  }
  await register(fake.amp, failing)
  await fake.commands.start.handler(fake.ctx)
  expect(fake.notes).toEqual(["Feega failed: spawn npx ENOENT"])
})

test("dispose stops the editor", async () => {
  const fake = fakeAmp()
  const spawned = fakeSpawn()
  await register(fake.amp, spawned.spawn)
  await fake.commands.start.handler(fake.ctx)
  await fake.disposers[0]()
  expect(spawned.calls[0].kills).toBe(1)
})
