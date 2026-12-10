import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const html = readFileSync(new URL('../panel.html', import.meta.url), 'utf8')
const literal = html.match(/var MESSAGES = (\{[\s\S]*?\n {6}\})/)[1]
const messages = vm.runInNewContext('(' + literal + ')')

const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((match) => match[1])

test('every translated element has an English and a Simplified Chinese string', () => {
  assert.ok(keys.length > 0)
  for (const key of keys) {
    assert.equal(typeof messages.en[key], 'string', 'missing en.' + key)
    assert.equal(typeof messages['zh-CN'][key], 'string', 'missing zh-CN.' + key)
    assert.ok(messages.en[key].length > 0, 'empty en.' + key)
    assert.ok(messages['zh-CN'][key].length > 0, 'empty zh-CN.' + key)
  }
})

test('Simplified Chinese strings differ from English', () => {
  for (const key of keys) {
    assert.notEqual(messages['zh-CN'][key], messages.en[key], 'untranslated ' + key)
  }
})

test('English stays the default unless the browser language is Chinese', () => {
  assert.match(html, /\/\^zh\/i\.test\(navigator\.language \|\| ''\) \? 'zh-CN' : 'en'/)
})

test('the panel script parses', () => {
  for (const [, source] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => new vm.Script(source))
  }
})
