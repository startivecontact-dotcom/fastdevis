import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (f: string) => readFileSync(new URL(`../src/widget/${f}`, import.meta.url), 'utf8')

test('le script assemblé du widget est valide', () => {
  const source = read('quai.js')
  assert.ok(source.startsWith('// Variables used by Scriptable.'))
  for (const slot of ['const REGLAGE = {}', '// [suivi.js]']) assert.equal(source.split(slot).length, 2, slot)
  const engine = read('suivi.js').replace(/^export /gm, '')
  assert.doesNotMatch(engine, /^\s*(import|export)\b/m)
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
  assert.doesNotThrow(() => new AsyncFunction(source.replace('// [suivi.js]', () => engine)))
})
