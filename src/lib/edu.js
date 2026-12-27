// src/lib/edu.js
// ── NGUZO.EDU — data operations for the Claude Academy module ──
// Courses, lessons, progress, checkpoints, and the credential registry.

import { supabase } from './supabase.js'

// ── COURSE CONTENT ─────────────────────────────────────────────

/**
 * Every course the caller may see, ordered for display.
 *
 * RLS does the filtering: participants receive published courses only,
 * staff receive drafts too. That means the same call powers the learner
 * picker and the trainer selector without a role check here — see the
 * "Authenticated can read published courses" policy.
 */
export async function listCourses() {
  const { data, error } = await supabase
    .from('edu_courses')
    .select('id, code, title, subtitle, credential_name, credential_prefix, hours, issuer_org, is_published, disclaimer')
    .order('is_published', { ascending: false })
    .order('code')
  if (error) throw error
  return data ?? []
}

/** Full course tree: course → modules → lessons (content included). */
export async function getCourse(code = 'CAP-C') {
  const { data: course, error } = await supabase
    .from('edu_courses')
    .select('*')
    .eq('code', code)
    .single()
  if (error) throw error

  const { data: modules, error: mErr } = await supabase
    .from('edu_modules')
    .select('*, edu_lessons(*)')
    .eq('course_id', course.id)
    .order('sort_order')
  if (mErr) throw mErr

  modules.forEach(m => m.edu_lessons?.sort((a, b) => a.sort_order - b.sort_order))
  return { ...course, modules }
}

/** Learner: a module's checkpoint questions. The server leaves out the answer key. */
export async function getCheckpointQuestions(moduleId) {
  const { data, error } = await supabase
    .rpc('edu_checkpoint_questions_for_learner', { p_module_id: moduleId })
  if (error) throw error
  return data ?? []
}

/**
 * Staff: every checkpoint question in a course, grouped by module.
 * One round trip rather than one per module — the whole bank is 64 rows.
 * Includes correct_index and explanation, which the participant view must
 * never receive; this is why it is a separate staff-only helper.
 */
export async function getCourseQuestionBank(courseId) {
  const { data, error } = await supabase
    .from('edu_checkpoint_questions')
    .select('*, edu_modules!inner(id, title, sort_order, course_id)')
    .eq('edu_modules.course_id', courseId)
    .order('sort_order')
  if (error) throw error

  const byModule = new Map()
  for (const q of data ?? []) {
    const m = q.edu_modules
    if (!byModule.has(m.id)) {
      byModule.set(m.id, { id: m.id, title: m.title, sortOrder: m.sort_order, questions: [] })
    }
    byModule.get(m.id).questions.push(q)
  }
  return [...byModule.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(m => ({ ...m, questions: m.questions.sort((a, b) => a.sort_order - b.sort_order) }))
}

// ── PROGRESS ───────────────────────────────────────────────────

/** All completed lesson ids for a participant. */
export async function getProgress(participantId) {
  const { data, error } = await supabase
    .from('edu_progress')
    .select('lesson_id, completed_at')
    .eq('participant_id', participantId)
  if (error) throw error
  return data
}

/** Mark one lesson complete (idempotent). */
export async function markLessonComplete(participantId, lessonId) {
  const { error } = await supabase
    .from('edu_progress')
    .upsert(
      { participant_id: participantId, lesson_id: lessonId },
      { onConflict: 'participant_id,lesson_id', ignoreDuplicates: true },
    )
  if (error) throw error
}

/** Checkpoint attempts for a participant (all modules). */
export async function getCheckpointAttempts(participantId) {
  const { data, error } = await supabase
    .from('edu_checkpoint_attempts')
    .select('module_id, score, passed, attempted_at')
    .eq('participant_id', participantId)
    .order('attempted_at', { ascending: false })
  if (error) throw error
  return data
}

/**
 * Learner: submit a checkpoint. The server grades it, records the attempt and,
 * on a pass (80%), completes the checkpoint lesson.
 * Refused once the 3 tries are used, or after a pass (sql/0026).
 * Returns { score, correct, total, passed, tries_allowed, tries_left, results: { [questionId]:
 * { is_correct, correct_index?, explanation? } } }; the last two come only
 * with a pass, because a retake uses the same questions.
 */
export async function submitCheckpointAttempt(moduleId, answers) {
  const { data, error } = await supabase
    .rpc('edu_submit_checkpoint', { p_module_id: moduleId, p_answers: answers })
  if (error) throw error
  return data
}

/** Learner: { passed, tries_allowed, tries_left } for one checkpoint. */
export async function getCheckpointStanding(moduleId) {
  const { data, error } = await supabase
    .rpc('edu_my_checkpoint_standing', { p_module_id: moduleId })
  if (error) throw error
  return data
}

/** Staff: give a locked-out learner a fresh set of tries at one checkpoint. */
export async function grantCheckpointTries(participantId, moduleId) {
  const { error } = await supabase
    .rpc('edu_grant_checkpoint_tries', { p_participant_id: participantId, p_module_id: moduleId })
  if (error) throw error
}

// ── CREDENTIALS (EDU.REGISTRY) ─────────────────────────────────

/** Credentials held by a participant. */
export async function getMyCredentials(participantId) {
  const { data, error } = await supabase
    .from('edu_credentials')
    // The disclaimer is printed on the certificate, so it has to travel with
    // the credential rather than being assumed by the PDF generator.
    .select('*, edu_courses(disclaimer)')
    .eq('participant_id', participantId)
    .order('issued_at', { ascending: false })
  if (error) throw error
  return data
}

/** Staff: full registry. */
export async function getCredentialRegistry() {
  const { data, error } = await supabase
    .from('edu_credentials')
    .select('*, edu_courses(disclaimer)')
    .order('issued_at', { ascending: false })
  if (error) throw error
  return data
}

/** Staff: issue a credential. Generates the registry code server-side. */
export async function issueCredential({ course, participantId, holderName, issuedBy = null, expiresMonths = null }) {
  const { data: codeData, error: codeErr } = await supabase
    .rpc('edu_next_credential_code', { p_prefix: course.credential_prefix, p_course_code: course.code })
  if (codeErr) throw codeErr

  const expires_at = expiresMonths
    ? new Date(Date.now() + expiresMonths * 30.44 * 24 * 3600 * 1000).toISOString()
    : null

  const { data, error } = await supabase
    .from('edu_credentials')
    .insert({
      credential_code: codeData,
      course_id: course.id,
      participant_id: participantId,
      holder_name: holderName,
      credential_name: course.credential_name,
      issuer_org: course.issuer_org,
      issued_by: issuedBy,
      expires_at,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

/** Staff: revoke a credential. */
export async function revokeCredential(credentialId) {
  const { error } = await supabase
    .from('edu_credentials')
    .update({ status: 'revoked' })
    .eq('id', credentialId)
  if (error) throw error
}

/** PUBLIC (EDU.VERIFY): look up a credential by code. Works logged out. */
export async function verifyCredential(code) {
  const { data, error } = await supabase.rpc('edu_verify_credential', { p_code: code })
  if (error) throw error
  return data?.[0] ?? null
}

// ── STAFF DASHBOARD ────────────────────────────────────────────

/** Staff: per-participant academy progress rollup. */
export async function getAcademyOverview(courseId) {
  const [{ data: participants, error: pErr }, { data: progress, error: gErr },
         { data: attempts, error: aErr }, { data: lessons, error: lErr },
         { data: grants, error: grErr }] = await Promise.all([
    supabase.from('participants').select('id, full_name, cts_id, program_source'),
    supabase.from('edu_progress').select('participant_id, lesson_id'),
    supabase.from('edu_checkpoint_attempts').select('participant_id, module_id, score, passed, attempted_at'),
    supabase.from('edu_lessons').select('id, module_id, edu_modules!inner(course_id, status)')
      .eq('edu_modules.course_id', courseId).eq('edu_modules.status', 'available'),
    supabase.from('edu_checkpoint_grant').select('participant_id, module_id, granted_at'),
  ])
  if (pErr) throw pErr
  if (gErr) throw gErr
  if (aErr) throw aErr
  if (lErr) throw lErr
  if (grErr) throw grErr

  const lessonIds = new Set(lessons.map(l => l.id))
  const total = lessonIds.size

  return (participants ?? []).map(p => {
    const done = (progress ?? []).filter(g => g.participant_id === p.id && lessonIds.has(g.lesson_id)).length
    const myAttempts = (attempts ?? []).filter(a => a.participant_id === p.id)
    const bestByModule = {}
    myAttempts.forEach(a => {
      bestByModule[a.module_id] = Math.max(bestByModule[a.module_id] ?? 0, Number(a.score))
    })
    // Same rules as the server: any pass counts, and 3 failures since the last
    // grant lock the checkpoint.
    const passedModuleIds = new Set(myAttempts.filter(a => a.passed).map(a => a.module_id))
    const lockedModuleIds = new Set(Object.keys(bestByModule).filter(id => {
      if (passedModuleIds.has(id)) return false
      const since = Math.max(0, ...(grants ?? [])
        .filter(g => g.participant_id === p.id && g.module_id === id).map(g => Date.parse(g.granted_at)))
      return myAttempts.filter(a => a.module_id === id && Date.parse(a.attempted_at) > since).length >= 3
    }))
    return {
      ...p,
      lessonsDone: done,
      lessonsTotal: total,
      pct: total ? Math.round((done / total) * 100) : 0,
      passedModuleIds,
      lockedModuleIds,
      bestByModule,
    }
  })
}
