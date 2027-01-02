// src/modules/studio/studioApi.js
// ── Creator Studio — Supabase calls (RLS: staff of the row's tenant read/write,
//    super_admin deletes; see sql/0021_tenant_scope_growth_modules.sql)

import { supabase } from '../../lib/supabase.js'
import { withTenant, scoped, tenantFolder } from '../../lib/activeTenant.js'
import { productionPlan, productionBrief } from '../growth/legacyPlaybook.js'
import { cleanScriptName, renderJobError } from './renderQueue.js'
import { imageJobError } from './imageQueue.js'

export const BUCKET = 'studio-assets'

export const STAGES = ['idea', 'pre-production', 'production', 'post-production', 'final-cut', 'delivered', 'on-hold']
export const PROJECT_KINDS = ['film', 'animated-series', 'explainer', 'short-form', 'ad', 'social-image', 'print', 'audio', 'other']
export const ASSET_KINDS = ['image', 'video', 'audio', 'voice', 'character', 'location', 'vehicle', 'logo', 'doc', 'other']
export const PRIORITIES = ['critical', 'high', 'normal', 'low']

const must = ({ data, error }) => { if (error) throw error; return data }

export const listProjects = () =>
  scoped(supabase.from('studio_project').select('*')).order('updated_at', { ascending: false }).then(must)

export const listTasks = () =>
  scoped(supabase.from('studio_task').select('*')).order('due_date', { ascending: true, nullsFirst: false }).order('sort').then(must)

export const listAssets = () =>
  scoped(supabase.from('studio_asset').select('*')).order('created_at', { ascending: false }).limit(500).then(must)

export const createProject = row =>
  supabase.from('studio_project').insert(withTenant(row)).select().single().then(must)

export const updateProject = (id, patch) =>
  supabase.from('studio_project').update(patch).eq('id', id).select().single().then(must)

export const createTasks = rows =>
  rows.length ? supabase.from('studio_task').insert(withTenant(rows)).then(must) : Promise.resolve([])

export const updateTask = (id, patch) =>
  supabase.from('studio_task').update(patch).eq('id', id).then(must)

export const createAssets = rows =>
  supabase.from('studio_asset').insert(withTenant(rows)).select().then(must)

export const updateAsset = (id, patch) =>
  supabase.from('studio_asset').update(patch).eq('id', id).then(must)

/**
 * Opens (or finds) the Creator Studio project for an approved Campaign Studio
 * asset and fills its production queue from the playbook plan. One project
 * per asset, enforced by a unique index, so pressing twice is harmless.
 */
export async function projectFromCampaignAsset(asset) {
  const existing = await supabase.from('studio_project').select('*').eq('campaign_asset_id', asset.id).maybeSingle().then(must)
  if (existing) return { project: existing, created: false }
  const plan = productionPlan(asset)
  const project = await createProject({
    title: plan.title.slice(0, 200),
    kind: plan.projectKind,
    logline: `${plan.type} for ${asset.campaign}${plan.audience ? ` · ${plan.audience}` : ''}`,
    stage: 'pre-production',
    brief: productionBrief(asset),
    air_date: plan.air,
    campaign_asset_id: asset.id,
  })
  await createTasks(plan.queue.map((q, i) => ({ ...q, project_id: project.id, sort: i })))
  return { project, created: true }
}

/** Saves the final cut on the project and mirrors it onto the campaign asset. */
export async function setFinalMedia(project, url) {
  const value = url.trim() || null
  const saved = await updateProject(project.id, { final_media_url: value })
  if (project.campaign_asset_id) {
    await supabase.from('growth_campaign_asset').update({ media_url: value }).eq('id', project.campaign_asset_id).then(must)
  }
  return saved
}

/** Uploads a file to the private vault bucket and returns its storage path. */
export async function uploadAssetFile(file) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Sign in required')
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-80)
  const path = `${tenantFolder()}${user.id}/${Date.now()}-${safe}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined })
  if (error) throw error
  return path
}

/** Short-lived links for private vault files, keyed by storage path. */
export async function signedUrls(paths) {
  if (!paths.length) return {}
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
  if (error) throw error
  return Object.fromEntries((data ?? []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]))
}

/**
 * Parses a pasted list for bulk import. One asset per line:
 *   https://link                       → name taken from the file name
 *   Name | https://link                → named
 *   Name | https://link | kind | tags  → with kind and comma-separated tags
 * Returns { rows, errors } so bad lines are reported, not silently dropped.
 */
export function parseBulkAssets(text, source = 'import') {
  const rows = [], errors = []
  text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach((line, i) => {
    const parts = line.split('|').map(p => p.trim())
    const urlIdx = parts.findIndex(p => /^https:\/\/\S+$/.test(p))
    if (urlIdx === -1) { errors.push(`Line ${i + 1}: no https:// link`); return }
    const url = parts[urlIdx]
    const name = (urlIdx > 0 ? parts[0] : decodeURIComponent(url.split('?')[0].split('/').pop() || 'asset')).slice(0, 200)
    const kindRaw = (parts[urlIdx + 1] || '').toLowerCase()
    const kind = ASSET_KINDS.includes(kindRaw) ? kindRaw : guessKind(url)
    const tags = (parts[urlIdx + 2] || '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean).slice(0, 12)
    rows.push({ name: name || 'asset', url, kind, tags, source })
  })
  return { rows, errors }
}

export function guessKind(nameOrUrl) {
  const ext = String(nameOrUrl).split('?')[0].split('.').pop().toLowerCase()
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'image'
  if (['mp4', 'mov', 'webm'].includes(ext)) return 'video'
  if (['mp3', 'wav', 'm4a'].includes(ext)) return 'audio'
  if (['pdf', 'txt', 'doc', 'docx'].includes(ext)) return 'doc'
  return 'other'
}

// ── Render queue (studio_render_job) ────────────────────────────────────────
// Staff queue a script by name; the cloud render worker claims it, files the
// output in the vault and marks it done or failed. See sql/0022 and
// docs/creator-studio-autonomy.md.

export { SCRIPT_NAME, KNOWN_SCRIPTS, RENDER_STATUSES, cleanScriptName, renderJobError, jobTiming } from './renderQueue.js'

export const listRenderJobs = () =>
  scoped(supabase.from('studio_render_job').select('*')).order('requested_at', { ascending: false }).limit(100).then(must)

export async function requestRender({ script, projectId = null, note = '' }) {
  const name = cleanScriptName(script)
  if (!name) throw new Error('Use the script file name from tools/video/scripts, for example legacy-path-explainer.')
  const { data, error } = await supabase.from('studio_render_job')
    .insert(withTenant({ script: name, project_id: projectId || null, note: note.trim().slice(0, 500) || null }))
    .select().single()
  if (error) throw new Error(renderJobError(error))
  return data
}

export const cancelRenderJob = id =>
  supabase.from('studio_render_job').update({ status: 'cancelled' }).eq('id', id).eq('status', 'queued').then(must)

// ── Image queue (studio_image_job, sql/0026) ────────────────────────────────
// Staff describe a picture; the cloud image worker makes it with an in-house
// model and files it in the vault.

export { ASPECTS, ASPECT_LABELS, MAX_PROMPT, imageRequest } from './imageQueue.js'

export async function listImageJobs() {
  const { data, error } = await scoped(supabase.from('studio_image_job').select('*')).order('requested_at', { ascending: false }).limit(100)
  if (error) throw new Error(imageJobError(error))
  return data
}

export async function requestImage(row) {
  const { error } = await supabase.from('studio_image_job').insert(withTenant(row))
  if (error) throw new Error(imageJobError(error))
}

export const cancelImageJob = id =>
  supabase.from('studio_image_job').update({ status: 'cancelled' }).eq('id', id).eq('status', 'queued').then(must)
