import type { PluginAPI } from "@ampcode/plugin"
import { register } from "./src/register"
import { spawnChild } from "./src/spawn"

export const description = "Start and stop the Feega visual editor from the command palette"

export default function (amp: PluginAPI) {
  return register(amp, spawnChild)
}
