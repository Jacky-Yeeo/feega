import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IDLE, Phase, editorUrl, startCommand, started, withOutput } from '../feega.mjs'

test('reads the url from the editor ready line', () => {
  assert.equal(editorUrl(['feega: editor ready on http://localhost:4321']), 'http://localhost:4321')
})

test('reads the url from the Open Feega line', () => {
  assert.equal(editorUrl(['Open Feega → http://localhost:4321']), 'http://localhost:4321')
})

test('reads the url from the Opened Feega fallback line', () => {
  assert.equal(editorUrl(['No project here. Opened Feega → http://127.0.0.1:61329/']), 'http://127.0.0.1:61329/')
})

test('finds no url while the editor is still starting', () => {
  assert.equal(editorUrl(['npm warn exec downloading feega']), null)
})

test('output without a url keeps the session starting', () => {
  const session = started('t1')
  assert.deepEqual(withOutput(session, ['downloading']), session)
})

test('output with a url makes the session running', () => {
  const session = withOutput(started('t1'), ['editor ready on http://localhost:1'])
  assert.deepEqual(session, { phase: Phase.Running, url: 'http://localhost:1', terminalId: 't1' })
})

test('a new session starts idle', () => {
  assert.equal(IDLE.phase, Phase.Idle)
})

test('uses a PowerShell command on Windows', () => {
  assert.equal(
    startCommand('win32'),
    "$env:FEEGA_TELEMETRY='0'; $env:DO_NOT_TRACK='1'; npx.cmd --yes feega@latest"
  )
})

test('uses a POSIX command elsewhere', () => {
  assert.equal(startCommand('linux'), 'FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx --yes feega@latest')
  assert.equal(startCommand('darwin'), 'FEEGA_TELEMETRY=0 DO_NOT_TRACK=1 npx --yes feega@latest')
})
