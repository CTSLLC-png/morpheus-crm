import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkScript, parseVoice, voicesUsed } from './script.mjs'

const here = dirname(fileURLToPath(import.meta.url))   // tools/video, wherever the test is run from

const base = { title: 't', voice: 'en-us-lessac-medium', outputs: [{ name: '9x16', width: 1080, height: 1920 }] }
const one = scene => ({ ...base, scenes: [scene] })

test('every script and template in the repo passes the checker', () => {
  for (const dir of ['scripts', 'templates']) {
    for (const f of readdirSync(join(here, dir)).filter(f => f.endsWith('.json'))) {
      const script = JSON.parse(readFileSync(join(here, dir, f), 'utf8'))
      assert.deepEqual(checkScript(script, { exists: p => existsSync(join(here, p)) }), [], `${dir}/${f}`)
    }
  }
})

test('parseVoice splits a libritts speaker', () => {
  assert.deepEqual(parseVoice('en-us-libritts-high#90'), { model: 'en-us-libritts-high', speaker: 90 })
  assert.deepEqual(parseVoice('en-us-ryan-medium'), { model: 'en-us-ryan-medium', speaker: null })
})

test('voicesUsed lists scene overrides and skips silent beats', () => {
  const s = { ...base, scenes: [{ kind: 'title', headline: 'x', vo: 'a' }, { kind: 'story', vo: 'b', voice: 'en-us-amy-low' }, { kind: 'story', setting: 'x', vo: '', hold: 1, voice: 'en-gb-alan-low' }] }
  assert.deepEqual(voicesUsed(s).sort(), ['en-us-amy-low', 'en-us-lessac-medium'])
})

test('unknown kind and missing fields are reported', () => {
  assert.match(checkScript(one({ kind: 'nope', vo: 'a' }))[0], /unknown kind/)
  assert.match(checkScript(one({ kind: 'points', headline: 'h', vo: 'a' })).join(), /needs "items"/)
})

test('a silent scene needs a hold', () => {
  assert.match(checkScript(one({ kind: 'story', setting: 'x', vo: '' })).join(), /needs "hold"/)
  assert.deepEqual(checkScript(one({ kind: 'story', setting: 'x', vo: '', hold: 1.5 })), [])
})

test('voices must be installed ones; speakers only on libritts', () => {
  assert.match(checkScript(one({ kind: 'title', headline: 'h', vo: 'a', voice: 'made-up' })).join(), /unknown voice/)
  assert.match(checkScript(one({ kind: 'title', headline: 'h', vo: 'a', voice: 'en-us-ryan-medium#3' })).join(), /libritts/)
  assert.match(checkScript(one({ kind: 'title', headline: 'h', vo: 'a', voice: 'en-us-libritts-high#904' })).join(), /libritts/)
  assert.deepEqual(checkScript(one({ kind: 'title', headline: 'h', vo: 'a', voice: 'en-us-libritts-high#90' })), [])
})

test('images must stay under assets/ and exist', () => {
  assert.match(checkScript(one({ kind: 'story', image: '../../etc/x.png', vo: 'a' })).join(), /under assets/)
  assert.match(checkScript(one({ kind: 'story', image: 'assets/s/a.png', vo: 'a' }), { exists: () => false }).join(), /not found/)
  assert.deepEqual(checkScript(one({ kind: 'story', image: 'assets/s/a.png', vo: 'a' }), { exists: () => true }), [])
})

test('brand colours must be hex', () => {
  assert.match(checkScript({ ...one({ kind: 'title', headline: 'h', vo: 'a' }), brand: { colors: { primary: 'red' } } }).join(), /#rrggbb/)
})
