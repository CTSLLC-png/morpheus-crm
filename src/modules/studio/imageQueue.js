// src/modules/studio/imageQueue.js
// ── Creator Studio image queue: pure helpers (no Supabase), testable with
//    node --test. The database checks the same rules (sql/0026).

export const ASPECTS = ['9:16', '16:9', '1:1']
export const ASPECT_LABELS = { '9:16': 'Vertical 9:16', '16:9': 'Wide 16:9', '1:1': 'Square 1:1' }
export const MAX_PROMPT = 1500
export const MAX_SEED = 2147483647

/** Checks the form. Returns { row } ready to save, or { problem } in plain words. */
export function imageRequest({ name, prompt, aspect, seed, projectId }) {
  const n = String(name ?? '').trim(), p = String(prompt ?? '').trim(), s = String(seed ?? '').trim()
  if (!n || n.length > 120) return { problem: 'Give the picture a name of up to 120 characters.' }
  if (p.length < 10) return { problem: 'Describe the picture in at least 10 characters.' }
  if (p.length > MAX_PROMPT) return { problem: `Shorten the description to ${MAX_PROMPT} characters.` }
  if (!ASPECTS.includes(aspect)) return { problem: 'Choose a shape.' }
  if (s && !(/^\d{1,10}$/.test(s) && Number(s) <= MAX_SEED)) return { problem: 'The seed must be a whole number, or left empty.' }
  return { row: { name: n, prompt: p, aspect, seed: s ? Number(s) : null, project_id: projectId || null } }
}

/** Turns database refusals into sentences for staff. */
export function imageJobError(error) {
  if (error?.code === '42P01' || error?.code === 'PGRST205') return 'Generate image is not switched on yet: the database update (sql/0026) has not been applied.'
  if (error?.code === '23514' && /queue is full/i.test(error.message ?? '')) return error.message
  if (error?.code === '42501') return 'Only Creator Studio staff can queue pictures.'
  return error?.message ?? 'Could not queue the picture.'
}
