// tools/image/engine.mjs
// ── Runs the in-house image engine for one picture. The prompt is passed as a
//    plain argument (no shell), and the engine's own output is never printed:
//    it can repeat the prompt, and this repository's run logs are public.

import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
export const MODEL = 'FLUX.1-schnell (Q4_K_S)'
export const SIZES = { '9:16': [576, 1024], '16:9': [1024, 576], '1:1': [768, 768] }
export const MAX_SEED = 2147483647

export function engineArgs({ prompt, aspect, seed, out, threads = 4 }) {
  const size = SIZES[aspect]
  if (!size) throw new Error('unknown aspect')
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) throw new Error('bad seed')
  if (typeof prompt !== 'string' || prompt.trim().length < 10 || prompt.length > 1500) throw new Error('bad prompt')
  const m = f => `${HERE}models/${f}`
  return [
    '--diffusion-model', m('flux1-schnell-Q4_K_S.gguf'), '--t5xxl', m('t5xxl-Q4_K.gguf'),
    '--clip_l', m('clip_l.safetensors'), '--vae', m('ae.safetensors'),
    '-W', String(size[0]), '-H', String(size[1]), '--steps', '4', '--cfg-scale', '1',
    '--sampling-method', 'euler', '--vae-tiling', '-s', String(seed), '-t', String(threads),
    '-o', out, '-p', prompt,
  ]
}

export function generate({ bin = `${HERE}bin/sd-cli`, timeoutMs = 45 * 60000, ...job }) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now()
    const p = spawn(bin, engineArgs(job), { stdio: 'ignore', timeout: timeoutMs, killSignal: 'SIGKILL' })
    p.on('error', () => reject(new Error('The image engine could not start.')))
    p.on('close', (code, signal) => {
      if (signal) return reject(new Error(`The image engine was stopped (${signal}): out of time or memory.`))
      if (code !== 0) return reject(new Error(`The image engine stopped with code ${code}.`))
      let bytes = 0
      try { bytes = statSync(job.out).size } catch { /* handled below */ }
      if (bytes < 1000) return reject(new Error('The image engine finished without a picture.'))
      resolve({ seconds: Math.round((Date.now() - t0) / 1000), bytes })
    })
  })
}
