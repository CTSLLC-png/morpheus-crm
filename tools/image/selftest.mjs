// tools/image/selftest.mjs
// ── Makes one picture from a fixed, generic prompt to prove the engine works on
//    this machine and to time it. Never put story material here: it is public.
import { generate } from './engine.mjs'

const aspect = process.argv[2] || '9:16'
const prompt = 'Studio photograph of a glossy toy robot made of red plastic with visible elbow joints, standing on a miniature city street at night, wet pavement, purple and blue neon reflections, shallow depth of field, no text'
const r = await generate({ prompt, aspect, seed: 42, out: 'selftest.png' })
console.log(`Self-test picture: ${aspect}, ${r.seconds}s, ${Math.round(r.bytes / 1024)} KB`)
