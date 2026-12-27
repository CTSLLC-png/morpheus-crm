// src/modules/empowercare/index.jsx
// ── EmpowerCare — Health Insurance Contact Center Specialist ────
// 40-hour gated specialisation. The rules live in the database
// (empowercare.assessment drives gating; attempts are immutable once
// submitted; retention is derived from the funding instrument). This screen
// surfaces the assessment matrix and roster; it never edits a gate threshold,
// because changing one applies to future cohorts only and is an admin action.

import { useEffect, useState } from 'react'
import { fromModuleSchema } from '../../lib/morpheus.js'
import { supabase } from '../../lib/supabase.js'
import { DataState, ModuleHeader, Pill, Table, styles } from '../common/ModuleFrame.jsx'

const SCHEMA = 'empowercare'

function gateTone(isGate) { return isGate ? 'warn' : 'neutral' }

export default function EmpowerCareModule() {
  const [assessments, setAssessments] = useState({ loading: true })
  const [enrollments, setEnrollments] = useState({ loading: true })
  const [standings, setStandings] = useState([]) // per enrollment and assessment, once attempted
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  // Passes and tries are worked out in the database (sql/0027), so the screen
  // cannot disagree with what it enforces.
  async function loadStandings() {
    const { data, error: e } = await supabase.rpc('ec_attempt_standings')
    if (e) setError(e.message)
    else setStandings(data ?? [])
  }

  async function giveTries(enrollmentId, key) {
    setBusy(`${enrollmentId}:${key}`)
    setError(null)
    const { error: e } = await supabase.rpc('ec_grant_attempts', { p_enrollment_id: enrollmentId, p_assessment_key: key })
    if (e) setError(e.message)
    else await loadStandings()
    setBusy(null)
  }

  useEffect(() => {
    fromModuleSchema(SCHEMA, 'assessment', q => q.order('sort_order', { ascending: true }))
      .then(r => setAssessments({ loading: false, ...r }))
    fromModuleSchema(SCHEMA, 'enrollment', q => q.order('enrolled_at', { ascending: false }).limit(50))
      .then(r => setEnrollments({ loading: false, ...r }))
    loadStandings()
  }, [])

  const gateCount = (assessments.data ?? []).filter(a => a.is_gate).length
  const totalItems = (assessments.data ?? []).reduce((n, a) => n + (a.item_count ?? 0), 0)

  return (
    <div>
      <ModuleHeader
        title="EmpowerCare"
        subtitle="Health Insurance Contact Center Specialist — 40-hour gated specialisation"
        right={
          assessments.data && (
            <div style={{ display:'flex', gap:'8px' }}>
              <Pill tone="info">{assessments.data.length} assessments</Pill>
              <Pill tone="warn">{gateCount} gates</Pill>
              <Pill tone="neutral">{totalItems} items</Pill>
            </div>
          )
        }
      />

      <div style={{ marginBottom:'12px', fontSize:'13px', color:'#5B6B7F' }}>
        Assessment matrix — thresholds and gates are configuration. Editing one
        applies to <em>future</em> cohorts only; a learner who is stuck goes to
        remediation, never to a lowered threshold.
      </div>

      <DataState
        {...assessments}
        schema={SCHEMA}
        rows={assessments.data}
        empty="No assessments configured."
      >
        <Table
          columns={['Day', 'Assessment', 'Instrument', 'Items', 'Threshold', 'Gate', 'Tries']}
          rows={assessments.data ?? []}
          keyOf={a => a.key}
          renderRow={a => (
            <>
              <td style={{ ...styles.td, fontFamily:'monospace', color:'#5B6B7F' }}>{a.day ?? '—'}</td>
              <td style={{ ...styles.td, fontWeight:500 }}>{a.name}</td>
              <td style={{ ...styles.td, color:'#5B6B7F' }}>{a.instrument ?? '—'}</td>
              <td style={styles.td}>{a.item_count ?? '—'}</td>
              <td style={{ ...styles.td, fontFamily:'monospace' }}>{a.threshold ?? '—'}</td>
              <td style={styles.td}>
                {a.is_gate
                  ? <Pill tone={gateTone(true)}>{a.gate_type ?? 'GATE'}</Pill>
                  : <span style={{ color:'#9AA8B8', fontSize:'12px' }}>—</span>}
              </td>
              <td style={styles.td}>{a.remediation_limit == null ? '—' : a.remediation_limit + 1}</td>
            </>
          )}
        />
      </DataState>

      <div style={{ height:'26px' }} />
      <ModuleHeader title="Enrollments" subtitle="Learners currently moving through the program. A credential needs a pass on every assessment." />
      {error && <div style={{ ...styles.error, marginBottom:'12px' }} role="alert">{error}</div>}
      <DataState
        {...enrollments}
        schema={SCHEMA}
        rows={enrollments.data}
        empty="No learner has been enrolled in EmpowerCare yet. The program rules are configured and ready — the first cohort is the next step."
      >
        <Table
          columns={['Enrollment', 'State', 'Passed', 'Curriculum', 'Enrolled', 'Completed', 'Retain until']}
          rows={enrollments.data ?? []}
          keyOf={e => e.id}
          renderRow={e => (
            <>
              <td style={{ ...styles.td, fontFamily:'monospace', fontSize:'11px', color:'#5B6B7F' }}>
                {String(e.id).slice(0, 8)}
              </td>
              <td style={styles.td}><Pill tone="info">{e.state}</Pill></td>
              <td style={styles.td}>
                {standings.filter(s => s.enrollment_id === e.id && s.passed).length}/{assessments.data?.length ?? '—'}
                {standings.filter(s => s.enrollment_id === e.id && s.locked).map(s => {
                  const name = assessments.data?.find(a => a.key === s.assessment_key)?.name ?? s.assessment_key
                  return (
                    <div key={s.assessment_key} style={{ marginTop:'6px' }}>
                      <Pill tone="bad">{name}: no tries left</Pill>{' '}
                      <button type="button" disabled={busy === `${e.id}:${s.assessment_key}`}
                        aria-label={`Give 3 more tries at ${name}`}
                        style={{ padding:'4px 10px', border:'1px solid #CBD8E6', borderRadius:'7px', background:'#fff', color:'#0D1B2A', fontSize:'11px', cursor:'pointer' }}
                        onClick={() => giveTries(e.id, s.assessment_key)}>Give 3 more tries</button>
                    </div>
                  )
                })}
              </td>
              <td style={styles.td}>{e.curriculum_version ?? '—'}</td>
              <td style={styles.td}>{e.enrolled_at?.slice(0, 10) ?? '—'}</td>
              <td style={styles.td}>{e.completed_at?.slice(0, 10) ?? '—'}</td>
              <td style={{ ...styles.td, fontFamily:'monospace', color:'#5B6B7F' }}>
                {e.retain_until ?? '—'}
              </td>
            </>
          )}
        />
      </DataState>
    </div>
  )
}
