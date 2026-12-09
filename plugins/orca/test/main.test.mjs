import assert from 'node:assert/strict'
import { test } from 'node:test'
import activate from '../main.mjs'
import { startCommand as commandForPlatform } from '../feega.mjs'

function fakeOrca(host) {
  const commands = new Map()
  const handlers = new Map()
  const storage = new Map()
  const calls = []
  const orca = {
    commands: { register: (id, fn) => commands.set(id, fn) },
    panels: { handle: (name, fn) => handlers.set(name, fn) },
    host: {
      call: async (method, params) => {
        calls.push([method, params])
        if (method === 'storage.get') {
          return { value: storage.get(params.key) ?? null }
        }
        if (method === 'storage.set') {
          storage.set(params.key, params.value)
          return { ok: true }
        }
        return host[method](params)
      }
    }
  }
  activate(orca)
  return { commands, handlers, calls }
}

const host = (output) => ({
  'workspace.readContext': () => ({ workspaceId: 'w1', branch: 'main', displayName: 'app', terminals: [] }),
  'terminal.create': () => ({ terminalId: 't1' }),
  'terminal.read': () => ({ lines: output, truncated: false }),
  'terminal.close': () => ({ closed: true })
})

const startCommand = async () => {
  const { commands, calls } = fakeOrca(host([]))
  await commands.get('feega-start')()
  return calls.find(([method]) => method === 'terminal.create')[1]
}

test('Feega: Start runs npx feega@latest in the focused workspace', async () => {
  const create = await startCommand()
  assert.equal(create.workspaceId, 'w1')
  assert.equal(create.title, 'Feega')
  assert.equal(create.command, commandForPlatform())
})

test('Feega: Start disables telemetry and accepts the first npx prompt on Windows and POSIX', () => {
  assert.equal(
    commandForPlatform('win32'),
    "$env:FEEGA_TELEMETRY='0'; $env:DO_NOT_TRACK='1'; npx.cmd --yes feega@latest"
  )
  assert.equal(commandForPlatform('linux'), 'FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx --yes feega@latest')
  assert.equal(commandForPlatform('darwin'), 'FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx --yes feega@latest')
})

test('the panel status reports the editor url once Feega prints it', async () => {
  const { commands, handlers } = fakeOrca(host(['Open Feega → http://localhost:4321']))
  await commands.get('feega-start')()
  const status = await handlers.get('feega.status')()
  assert.equal(status.phase, 'running')
  assert.equal(status.url, 'http://localhost:4321')
})

test('Feega: Stop closes the terminal and goes idle', async () => {
  const { commands, handlers, calls } = fakeOrca(host([]))
  await commands.get('feega-start')()
  const status = await handlers.get('feega.stop')()
  assert.equal(status.phase, 'idle')
  assert.ok(calls.some(([method, params]) => method === 'terminal.close' && params.terminalId === 't1'))
})

test('Feega: Start without a focused workspace says so', async () => {
  const { commands } = fakeOrca({ ...host([]), 'workspace.readContext': () => null })
  await assert.rejects(commands.get('feega-start')(), /Focus a workspace/)
})
