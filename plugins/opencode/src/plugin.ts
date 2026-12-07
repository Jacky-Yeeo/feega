import type { Hooks } from "@opencode-ai/plugin"
import type { Plugin } from "@opencode/plugin"
import type { Spawn } from "./session"
import { createTools, START_DESCRIPTION, STOP_DESCRIPTION } from "./tools"

const NO_INPUT = { type: "object", properties: {}, additionalProperties: false } as const

export function createPlugin(spawn: Spawn) {
  const tools = createTools(spawn)

  return {
    id: "opencode-feega",

    async setup(ctx: Plugin.Context) {
      const dir = ctx.location.directory
      await ctx.tool.transform((editor) => {
        editor.add({
          name: "feega_start",
          description: START_DESCRIPTION,
          input: NO_INPUT,
          execute: async () => ({ content: await tools.start(dir) }),
        })
        editor.add({
          name: "feega_stop",
          description: STOP_DESCRIPTION,
          input: NO_INPUT,
          execute: async () => ({ content: await tools.stop(dir) }),
        })
      })
      return tools.dispose
    },

    async server(): Promise<Hooks> {
      return {
        dispose: async () => tools.dispose(),
        tool: {
          feega_start: {
            description: START_DESCRIPTION,
            args: {},
            execute: (_args, context) => tools.start(context.directory),
          },
          feega_stop: {
            description: STOP_DESCRIPTION,
            args: {},
            execute: (_args, context) => tools.stop(context.directory),
          },
        },
      }
    },
  }
}
