import { expect, test } from "bun:test"
import { createPlugin } from "../src/plugin"
import { fakeSpawn } from "./fake-spawn"

type Added = { name: string; description: string; input: unknown; execute: (input: unknown, context: unknown) => Promise<{ content: string }> }

function loadV2(spawn = fakeSpawn().spawn, directory = "/proj") {
  const plugin = createPlugin(spawn)
  const tools: Record<string, Added> = {}
  const ctx = {
    location: { directory },
    tool: {
      transform: async (cb: (editor: { add(tool: Added): void }) => void) => {
        cb({ add: (tool) => void (tools[tool.name] = tool) })
        return { dispose: async () => {} }
      },
    },
  }
  return { tools, ctx, run: () => (plugin as never as { setup(ctx: unknown): unknown }).setup(ctx), plugin }
}

test("the definition has an id", () => {
  expect(loadV2().plugin.id).toBe("opencode-feega")
})

test("setup registers feega_start and feega_stop with an empty object schema", async () => {
  const { tools, run } = loadV2()
  await run()
  expect(Object.keys(tools)).toEqual(["feega_start", "feega_stop"])
  expect(tools.feega_start.input).toEqual({ type: "object", properties: {}, additionalProperties: false })
})

test("feega_start runs in the plugin directory and returns the URL", async () => {
  const fake = fakeSpawn()
  const { tools, run } = loadV2(fake.spawn, "/proj")
  await run()
  const result = await tools.feega_start.execute({}, {})
  expect(fake.calls[0].cwd).toBe("/proj")
  expect(result.content).toContain("http://127.0.0.1:5392/")
})

test("feega_stop stops it and the cleanup stops anything left", async () => {
  const fake = fakeSpawn()
  const { tools, run } = loadV2(fake.spawn)
  const cleanup = (await run()) as () => void
  await tools.feega_start.execute({}, {})
  expect((await tools.feega_stop.execute({}, {})).content).toContain("stopped")
  expect(fake.calls[0].kills).toBe(1)
  await tools.feega_start.execute({}, {})
  cleanup()
  expect(fake.calls[1].kills).toBe(1)
})

test("the V1 server entry stays available", () => {
  expect(typeof loadV2().plugin.server).toBe("function")
})
