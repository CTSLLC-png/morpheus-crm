// tools/video/script.mjs
// ── Pure helpers for video scripts: voice names, the scene kinds the template
//    can draw, and a checker that reports every problem before a render spends
//    minutes on voice and picture. No I/O except through the `exists` callback,
//    so it runs under node --test.

/** Scene kinds template.html can draw, with the fields each one needs. */
export const SCENE_KINDS = {
  // Legacy Path explainer scenes (kept as they were)
  family:   ['headline'],
  screener: ['headline', 'chips', 'note'],
  plan:     ['columns'],
  guides:   ['tiles', 'price'],
  // Any brand
  title:    ['headline'],
  points:   ['headline', 'items'],
  stat:     ['value', 'label'],
  steps:    ['steps'],
  quote:    ['quote'],
  compare:  ['left', 'right'],
  card:     ['headline'],
  story:    [],
  endcard:  ['headline'],
}

/** Voices setup.mjs downloads. "en-us-libritts-high#<n>" picks one of its 904 speakers. */
export const VOICES = [
  'en-us-lessac-medium', 'en-us-ryan-medium', 'en-us-amy-low', 'en-us-kathleen-low',
  'en-gb-alan-low', 'en-gb-southern_english_female-low', 'en-us-libritts-high',
]
const LIBRITTS_SPEAKERS = 904

/** "model" or "model#speaker" → { model, speaker }. */
export function parseVoice(voice) {
  const [model, sp] = String(voice ?? '').split('#')
  return { model, speaker: sp === undefined ? null : Number(sp) }
}

export function voicesUsed(script) {
  const set = new Set()
  for (const s of script.scenes ?? []) if (s.vo && s.vo.trim()) set.add(parseVoice(s.voice ?? script.voice).model)
  return [...set]
}

const HEX = /^#[0-9a-f]{6}$/i
const IMAGE = /^assets\/[A-Za-z0-9_\-/]+\.(png|jpe?g|webp)$/

/**
 * Returns a list of problems (empty when the script can render).
 * `exists(path)` checks image files, relative to tools/video.
 */
export function checkScript(script, { exists = () => true } = {}) {
  const p = []
  if (!script || typeof script !== 'object') return ['Script is not a JSON object']
  if (!script.title) p.push('Missing "title"')
  if (!Array.isArray(script.outputs) || !script.outputs.length) p.push('Missing "outputs" (for example 9x16 and 16x9)')
  for (const o of script.outputs ?? []) {
    if (!/^[a-z0-9x-]+$/i.test(o.name ?? '') || !(o.width > 0) || !(o.height > 0)) p.push(`Output ${JSON.stringify(o)} needs name, width and height`)
  }
  for (const [k, v] of Object.entries(script.brand?.colors ?? {})) {
    if (!HEX.test(v)) p.push(`brand.colors.${k} must be a #rrggbb colour`)
  }
  const logo = script.brand?.logo
  if (logo && !IMAGE.test(logo)) p.push(`brand.logo must be a .png/.jpg/.webp under assets/ (got ${logo})`)
  else if (logo && !exists(logo)) p.push(`brand.logo ${logo} not found in tools/video`)
  if (!Array.isArray(script.scenes) || !script.scenes.length) { p.push('Missing "scenes"'); return p }

  script.scenes.forEach((s, i) => {
    const at = `Scene ${i + 1} (${s.kind ?? 'no kind'})`
    const need = SCENE_KINDS[s.kind]
    if (!need) { p.push(`${at}: unknown kind. Use one of ${Object.keys(SCENE_KINDS).join(', ')}`); return }
    for (const f of need) {
      const v = s[f]
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) p.push(`${at}: needs "${f}"`)
    }
    if (s.kind === 'story' && !s.image && !s.setting && !s.vo) p.push(`${at}: a story scene needs an image, a setting or a line`)
    if (s.image && !IMAGE.test(s.image)) p.push(`${at}: image must be a .png/.jpg/.webp under assets/ (got ${s.image})`)
    else if (s.image && !exists(s.image)) p.push(`${at}: image ${s.image} not found in tools/video`)
    if (s.vo != null && typeof s.vo !== 'string') p.push(`${at}: "vo" must be text`)
    if ((!s.vo || !s.vo.trim()) && !(s.hold > 0)) p.push(`${at}: a silent scene needs "hold" (seconds on screen)`)
    if (s.vo && s.vo.trim()) {
      const { model, speaker } = parseVoice(s.voice ?? script.voice)
      if (!model) p.push(`${at}: no voice (set "voice" on the script or the scene)`)
      else if (!VOICES.includes(model)) p.push(`${at}: unknown voice ${model}. Use one of ${VOICES.join(', ')}`)
      else if (speaker != null && (model !== 'en-us-libritts-high' || !Number.isInteger(speaker) || speaker < 0 || speaker >= LIBRITTS_SPEAKERS)) {
        p.push(`${at}: "#speaker" works only with en-us-libritts-high, 0 to ${LIBRITTS_SPEAKERS - 1}`)
      }
    }
  })
  return p
}

// CLI: npm run check -- scripts/<name>.json [more.json …]  → lists problems, exits 1 if any.
import { readFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let bad = 0
  for (const f of process.argv.slice(2)) {
    let problems
    try { problems = checkScript(JSON.parse(readFileSync(f, 'utf8')), { exists: existsSync }) } catch (e) { problems = [e.message] }
    if (problems.length) { bad++; console.log(`✗ ${f}\n  - ${problems.join('\n  - ')}`) } else console.log(`✓ ${f}`)
  }
  if (!process.argv[2]) { console.log('Usage: npm run check -- scripts/<name>.json'); bad = 1 }
  process.exit(bad ? 1 : 0)
}
