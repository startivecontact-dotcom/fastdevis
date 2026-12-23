import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('le script du widget est valide et garde son emplacement de réglage', () => {
  const source = readFileSync(new URL('../src/widget/quai.js', import.meta.url), 'utf8')
  assert.equal(source.split('const REGLAGE = {}').length, 2)
  assert.ok(source.startsWith('// Variables used by Scriptable.'))
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
  assert.doesNotThrow(() => new AsyncFunction(source))
})
