// node --test tools/image/worker.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { run, waiting } from './worker.mjs'
import { engineArgs } from './engine.mjs'

const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const SECRET = 'an unreleased character prompt'
const job = { id: ID, name: 'Secret name', prompt: SECRET, aspect: '9:16', seed: null, project_id: null }

function fakeAgent(jobs) {
  const calls = [], queue = [...jobs]
  const fetchImpl = async (url, init) => {
    if (init.method === 'PUT') { calls.push({ action: 'PUT' }); return { ok: true, status: 200 } }
    const body = JSON.parse(init.body); calls.push(body)
    const reply = body.action === 'claim_image_job' ? { job: queue.shift() ?? null }
      : body.action === 'sign_upload' ? { url: 'https://x.test/put' }
      : body.action === 'count_image_jobs' ? { waiting: queue.length } : {}
    return { ok: true, status: 200, json: async () => ({ ok: true, ...reply }) }
  }
  return { calls, fetchImpl }
}
const paint = async ({ out }) => { writeFileSync(out, 'x'.repeat(2000)); return { seconds: 1, bytes: 2000 } }

test('a job is made, uploaded, listed and finished with its seed', async () => {
  const a = fakeAgent([job]), logs = []
  const t = await run({ key: 'k', fetchImpl: a.fetchImpl, generate: paint, log: l => logs.push(l) })
  assert.deepEqual(t, { done: 1, failed: 0 })
  assert.deepEqual(a.calls.map(c => c.action), ['claim_image_job', 'sign_upload', 'PUT', 'register', 'finish_image_job', 'claim_image_job'])
  const fin = a.calls[4]
  assert.equal(fin.ok, true); assert.ok(Number.isInteger(fin.seed))
  assert.match(a.calls[3].assets[0].notes, /AI-generated/)
})

test('prompts and names never reach the log, even on failure', async () => {
  const logs = []
  const a = fakeAgent([job, job])
  let n = 0
  const generate = async o => { if (n++) throw new Error(`engine choked on ${SECRET}`); return paint(o) }
  const t = await run({ key: 'k', fetchImpl: a.fetchImpl, generate, log: l => logs.push(l) })
  assert.deepEqual(t, { done: 1, failed: 1 })
  assert.ok(!logs.join('\n').includes(SECRET) && !logs.join('\n').includes('Secret name'))
  assert.equal(a.calls.find(c => c.action === 'finish_image_job' && !c.ok).job_id, ID)
})

test('stops claiming when another picture would not fit in the time left', async () => {
  const a = fakeAgent([job, job, job]); let clock = 0
  const generate = async o => { clock += 40; return paint(o) }
  const t = await run({ key: 'k', fetchImpl: a.fetchImpl, generate, log() {}, budgetMs: 100, now: () => clock })
  assert.equal(t.done, 2)
})

test('the queue count is read without claiming', async () => {
  const a = fakeAgent([job])
  assert.equal(await waiting({ key: 'k', fetchImpl: a.fetchImpl }), 1)
  assert.deepEqual(a.calls.map(c => c.action), ['count_image_jobs'])
})

test('engine arguments are checked and the prompt stays one argument', () => {
  const ok = { prompt: '--steps 99; rm -rf / and more', aspect: '1:1', seed: 7, out: 'o.png' }
  const args = engineArgs(ok)
  assert.equal(args.at(-2), '-p'); assert.equal(args.at(-1), ok.prompt)
  for (const bad of [{ aspect: '4:3' }, { seed: -1 }, { seed: 1.5 }, { prompt: 'short' }, { prompt: 'x'.repeat(1501) }])
    assert.throws(() => engineArgs({ ...ok, ...bad }))
})
