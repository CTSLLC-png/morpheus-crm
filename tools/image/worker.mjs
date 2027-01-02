// tools/image/worker.mjs
// ── The cloud worker's side of Creator Studio → Generate image. Talks only to
//    the studio-agent edge function.
//
//    STUDIO_AGENT_KEY=… node worker.mjs waiting   → writes waiting=<n> to $GITHUB_OUTPUT
//    STUDIO_AGENT_KEY=… node worker.mjs run       → works the queue until it is empty or time is short
//
//    PRIVACY: this repository is public, so its run logs are too. Prompts and
//    picture names are never printed, written to an output or kept as a run
//    artifact. Logs carry job ids, sizes and timings only.

import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { randomInt } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { generate as runEngine, MODEL, SIZES, MAX_SEED } from './engine.mjs'

const DEFAULT_URL = 'https://ymavrmekxiwdphdyteau.supabase.co/functions/v1/studio-agent'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function agent({ url = DEFAULT_URL, key, fetchImpl = fetch }) {
  if (!key) throw new Error('STUDIO_AGENT_KEY is not set')
  return async body => {
    const r = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-key': key }, body: JSON.stringify(body) })
    const data = await r.json().catch(() => ({}))
    if (!r.ok || !data.ok) throw new Error(`studio-agent ${body.action} failed (${r.status})`)
    return data
  }
}

export async function waiting(opts) {
  const n = Number((await agent(opts)({ action: 'count_image_jobs' })).waiting)
  return Number.isInteger(n) && n > 0 ? n : 0
}

/** Makes one claimed picture and files it in the vault. */
async function work({ call, job, generate, fetchImpl, dir, log }) {
  const seed = job.seed ?? randomInt(0, MAX_SEED)
  const out = join(dir, `${job.id}.png`)
  const made = await generate({ prompt: job.prompt, aspect: job.aspect, seed, out })
  const path = `renders/images/${job.id}/image.png`
  const signed = await call({ action: 'sign_upload', path })
  const put = await fetchImpl(signed.url, { method: 'PUT', headers: { 'content-type': 'image/png', 'x-upsert': 'true' }, body: readFileSync(out) })
  if (!put.ok) throw new Error(`Upload failed (${put.status}).`)
  const [w, h] = SIZES[job.aspect]
  await call({
    action: 'register', project_id: job.project_id ?? null,
    assets: [{
      path, name: job.name, tags: ['ai-generated', 'flux-schnell', job.aspect],
      notes: `AI-generated in house. Model: ${MODEL}, Apache 2.0. Size: ${w}x${h}. Seed: ${seed}. Prompt: ${job.prompt}`,
    }],
  })
  await call({ action: 'finish_image_job', job_id: job.id, ok: true, seed })
  log(`  done ${job.id}: ${w}x${h}, ${made.seconds}s`)
}

export async function run({ generate = runEngine, fetchImpl = fetch, log = console.log, runUrl = null, budgetMs = 60 * 60000, now = Date.now, ...opts }) {
  const call = agent({ ...opts, fetchImpl })
  const dir = mkdtempSync(join(tmpdir(), 'studio-image-'))
  const start = now()
  const tally = { done: 0, failed: 0 }
  let longest = 0
  try {
    // Start another picture only if one as slow as the slowest so far still fits.
    while (now() - start + longest < budgetMs) {
      const { job } = await call({ action: 'claim_image_job', run_url: runUrl })
      if (!job) break
      const t = now()
      try {
        if (!UUID.test(job.id ?? '') || !SIZES[job.aspect]) throw new Error('Job failed validation on the worker.')
        await work({ call, job, generate, fetchImpl, dir, log })
        tally.done++
      } catch (e) {
        tally.failed++
        log(`  failed ${UUID.test(job.id ?? '') ? job.id : '(bad id)'}`)
        // The reason goes to the private job row, not the public log.
        if (UUID.test(job.id ?? '')) await call({ action: 'finish_image_job', job_id: job.id, ok: false, error: String(e.message).slice(0, 500) })
      }
      longest = Math.max(longest, now() - t)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
  log(`Pictures made: ${tally.done}. Failed: ${tally.failed}.`)
  return tally
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { GITHUB_SERVER_URL: s, GITHUB_REPOSITORY: r, GITHUB_RUN_ID: id, GITHUB_OUTPUT: gh } = process.env
  const opts = { url: process.env.STUDIO_AGENT_URL || DEFAULT_URL, key: process.env.STUDIO_AGENT_KEY }
  const main = async () => {
    if (process.argv[2] === 'waiting') {
      const n = await waiting(opts)
      if (gh) appendFileSync(gh, `waiting=${n}\n`)
      console.log(`Pictures waiting: ${n}`)
    } else if (process.argv[2] === 'run') {
      await run({ ...opts, runUrl: s && r && id ? `${s}/${r}/actions/runs/${id}` : null })
    } else throw new Error('Usage: node worker.mjs waiting | run')
  }
  main().catch(e => { console.error(e.message); process.exit(1) })
}
