import { expect, test } from "bun:test"
import { createPlugin } from "../src/plugin"
import { fakeSpawn as fake } from "./fake-spawn"

const context = (directory: string) => ({ directory }) as never

test("registers feega_start and feega_stop", async () => {
  const hooks = await createPlugin(fake().spawn).server()
  expect(Object.keys(hooks.tool ?? {})).toEqual(["feega_start", "feega_stop"])
})

test("feega_start runs in the session directory and returns the URL", async () => {
  const { spawn, calls } = fake()
  const hooks = await createPlugin(spawn).server()
  const out = await hooks.tool!.feega_start.execute({}, context("/proj"))
  expect(calls[0].cwd).toBe("/proj")
  expect(out).toContain("http://127.0.0.1:5392/")
})

test("feega_stop stops the editor started for the directory", async () => {
  const { spawn, calls } = fake()
  const hooks = await createPlugin(spawn).server()
  await hooks.tool!.feega_start.execute({}, context("/proj"))
  const out = await hooks.tool!.feega_stop.execute({}, context("/proj"))
  expect(calls[0].kills).toBe(1)
  expect(out).toContain("stopped")
})

test("feega_stop says so when nothing runs", async () => {
  const hooks = await createPlugin(fake().spawn).server()
  expect(await hooks.tool!.feega_stop.execute({}, context("/proj"))).toContain("not running")
})

test("dispose stops every editor", async () => {
  const { spawn, calls } = fake()
  const hooks = await createPlugin(spawn).server()
  await hooks.tool!.feega_start.execute({}, context("/proj"))
  await hooks.dispose!()
  expect(calls[0].kills).toBe(1)
})
