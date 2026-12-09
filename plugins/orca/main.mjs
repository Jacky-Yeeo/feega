import { IDLE, Phase, STATE_KEY, TERMINAL_TITLE, startCommand, started, withOutput } from './feega.mjs'

const OUTPUT_LINES = 400

export default function activate(orca) {
  const call = (method, params) => orca.host.call(method, params)

  async function load() {
    const stored = await call('storage.get', { key: STATE_KEY })
    return stored?.value ?? IDLE
  }

  async function save(session) {
    await call('storage.set', { key: STATE_KEY, value: session })
    return session
  }

  async function refresh() {
    const session = await load()
    if (session.phase === Phase.Idle) {
      return session
    }

    try {
      const output = await call('terminal.read', { terminalId: session.terminalId, maxLines: OUTPUT_LINES })
      return save(withOutput(session, output.lines))
    } catch {
      return save(IDLE)
    }
  }

  async function start() {
    const current = await refresh()
    if (current.phase !== Phase.Idle) {
      return current
    }

    const context = await call('workspace.readContext', {})
    if (!context?.workspaceId) {
      throw new Error('Focus a workspace first.')
    }

    const { terminalId } = await call('terminal.create', {
      workspaceId: context.workspaceId,
      title: TERMINAL_TITLE,
      command: startCommand()
    })
    return save(started(terminalId))
  }

  async function stop() {
    const session = await load()
    if (session.phase === Phase.Idle) {
      return session
    }

    await call('terminal.close', { terminalId: session.terminalId }).catch(() => null)
    return save(IDLE)
  }

  const describe = (session) => {
    if (session.phase === Phase.Running) {
      return `Feega is running. Open the Feega panel to open the editor: ${session.url}`
    }
    if (session.phase === Phase.Starting) {
      return 'Feega is starting in its terminal. Open the Feega panel for the editor link.'
    }
    return 'Feega is stopped.'
  }

  orca.commands.register('feega-start', async () => describe(await start()))
  orca.commands.register('feega-stop', async () => describe(await stop()))

  orca.panels.handle('feega.status', refresh)
  orca.panels.handle('feega.start', start)
  orca.panels.handle('feega.stop', stop)
}
