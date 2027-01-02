// node --test src/modules/studio/imageQueue.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { imageRequest, imageJobError, ASPECTS, MAX_SEED } from './imageQueue.js'
import { SIZES, MAX_SEED as WORKER_MAX } from '../../../tools/image/engine.mjs'

const ok = { name: ' Set ', prompt: ' an empty miniature room ', aspect: '9:16', seed: '', projectId: '' }

test('a good request is trimmed and ready to save', () => {
  assert.deepEqual(imageRequest(ok).row, { name: 'Set', prompt: 'an empty miniature room', aspect: '9:16', seed: null, project_id: null })
  assert.equal(imageRequest({ ...ok, seed: '0' }).row.seed, 0)
})
test('bad requests are explained', () => {
  for (const bad of [{ name: '' }, { prompt: 'short' }, { prompt: 'x'.repeat(1501) }, { aspect: '4:3' }, { seed: '-1' }, { seed: '1.5' }, { seed: '9999999999' }])
    assert.ok(imageRequest({ ...ok, ...bad }).problem)
})
test('the screen and the worker agree on shapes and seeds', () => {
  assert.deepEqual([...ASPECTS].sort(), Object.keys(SIZES).sort()); assert.equal(MAX_SEED, WORKER_MAX)
})
test('a missing table reads as not switched on', () => {
  assert.match(imageJobError({ code: 'PGRST205' }), /not switched on/)
})
