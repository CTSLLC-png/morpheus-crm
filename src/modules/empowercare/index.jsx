// src/modules/empowercare/index.jsx
// ── EmpowerCare — Health Insurance Contact Center Specialist ────
// 40-hour gated specialisation. The rules live in the database: gates, tries,
// pass or fail, and who may be credentialed (sql/0027, sql/0028). This screen
// sends scores and shows what the database decided; it never edits a gate
// threshold, because that applies to future cohorts and is an admin action.

import { useEffect, useState } from 'react'
import { fromModuleSchema } from '../../lib/morpheus.js'
import { supabase } from '../../lib/supabase.js'
import { DataState, ModuleHeader, Pill, Table, styles } from '../common/ModuleFrame.jsx'
import { EnrollCard, LearnerCard } from './Learners.jsx'
import { btn, field, when } from './ui.js'

const REF_TONE = { STALE: 'bad', REVIEW_DUE: 'warn', CURRENT: 'good' }

export default function EmpowerCareModule() {
  const [assessments, setAssessments] = useState({ loading: true })
  const [roster, setRoster] = useState({ loading: true })
  const [message, setMessage] = useState(null) // { tone: 'good' | 'bad', text }
  const [busy, setBusy] = useState(false)

  async function loadRoster() {
    const { data, error } = await supabase.rpc('ec_roster')
    setRoster(error ? { loading: false, error } : { loading: false, data })
  }

  useEffect(() => {
    fromModuleSchema('empowercare', 'assessment', q => q.order('sort_order', { ascending: true }))
      .then(r => setAssessments({ loading: false, ...r }))
    loadRoster()
  }, [])

  /** Run one database action, show the outcome, reload. Resolves true on success. */
  async function act(fn, args, done) {
    setBusy(true)
    setMessage(null)
    const { data, error } = await supabase.rpc(fn, args)
    const refused = error?.message ?? data?.blocked
    setMessage(refused ? { tone: 'bad', text: refused } : { tone: 'good', text: typeof done === 'function' ? done(data) : done })
    await loadRoster()
    setBusy(false)
    return !refused
  }

  const list = assessments.data ?? []
  const refs = roster.data?.references ?? []
  const blocking = refs.filter(r => r.status === 'STALE' && r.days.some(d => d === 8 || d === 9))

  return (
    <div>
      <ModuleHeader
        title="EmpowerCare"
        subtitle="Health Insurance Contact Center Specialist — 40-hour gated specialisation"
        right={assessments.data && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <Pill tone="info">{list.length} assessments</Pill>
            <Pill tone="warn">{list.filter(a => a.is_gate).length} gates</Pill>
            <Pill tone="neutral">{list.reduce((n, a) => n + (a.item_count ?? 0), 0)} items</Pill>
          </div>
        )}
      />

      <div role="status" aria-live="polite">
        {message && (
          <div style={{ ...(message.tone === 'bad' ? styles.error : { ...styles.notice, background: '#E1F5EE', borderColor: '#B7E3D3', color: '#0F6E56' }), marginBottom: '14px' }}>
            {message.text}
          </div>
        )}
      </div>

      {blocking.length > 0 && (
        <div style={{ ...styles.notice, marginBottom: '14px' }}>
          <strong>Days 8 and 9 are closed to every learner.</strong>{' '}
          {blocking.map(r => `${r.id} (${r.topic})`).join(' and ')} {blocking.length > 1 ? 'are' : 'is'} past the review date.
          Check the current published version, then confirm under Regulatory references below.
        </div>
      )}

      <ModuleHeader title="Learners" subtitle="Record scores and hours. A credential needs a pass on every assessment." />
      <DataState {...roster} schema="empowercare" rows={roster.data ? [1] : null}>
        <EnrollCard data={roster.data} busy={busy} act={act} />
        {(roster.data?.enrollments ?? []).length === 0
          ? <div style={{ ...styles.card, ...styles.pad }}>No learner has been enrolled in EmpowerCare yet.</div>
          : roster.data.enrollments.map(e => <LearnerCard key={e.id} learner={e} assessments={list} busy={busy} act={act} />)}

        <div style={{ height: '26px' }} />
        <ModuleHeader title="Regulatory references" subtitle="Each is good for one year after someone checks it against the published source." />
        <Table
          columns={['Reference', 'Source', 'Days', 'Last checked', 'Review by', '']}
          rows={refs}
          keyOf={r => r.id}
          renderRow={r => <ReferenceRow r={r} busy={busy} act={act} />}
        />
      </DataState>

      <div style={{ height: '26px' }} />
      <ModuleHeader title="Assessment matrix" subtitle="Thresholds and gates are configuration. A learner who is stuck goes to remediation, never to a lowered threshold." />
      <DataState {...assessments} schema="empowercare" rows={assessments.data} empty="No assessments configured.">
        <Table
          columns={['Day', 'Assessment', 'Instrument', 'Items', 'Pass rule', 'Gate', 'Tries']}
          rows={list}
          keyOf={a => a.key}
          renderRow={a => (
            <>
              <td style={{ ...styles.td, fontFamily: 'monospace', color: '#5B6B7F' }}>{a.day}</td>
              <td style={{ ...styles.td, fontWeight: 500 }}>{a.name}</td>
              <td style={{ ...styles.td, color: '#5B6B7F' }}>{a.instrument}</td>
              <td style={styles.td}>{a.item_count}</td>
              <td style={styles.td}>{a.rule}</td>
              <td style={styles.td}>{a.is_gate ? <Pill tone="warn">{a.gate_type}</Pill> : '—'}</td>
              <td style={styles.td}>{a.remediation_limit + 1}</td>
            </>
          )}
        />
      </DataState>
    </div>
  )
}

function ReferenceRow({ r, busy, act }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  return (
    <>
      <td style={styles.td}><strong style={{ fontWeight: 500 }}>{r.id}</strong> {r.topic}</td>
      <td style={{ ...styles.td, color: '#5B6B7F' }}>{r.source}</td>
      <td style={styles.td}>{r.days.join(', ')}</td>
      <td style={styles.td}>{when(r.last_verified)}</td>
      <td style={styles.td}>{when(r.review_by)}{' '}<Pill tone={REF_TONE[r.status]}>{r.status.replace('_', ' ')}</Pill></td>
      <td style={styles.td}>
        {!open
          ? <button type="button" style={btn} aria-label={`Confirm ${r.id} as checked`} onClick={() => setOpen(true)}>I checked this</button>
          : (
            <form onSubmit={async ev => {
              ev.preventDefault()
              if (await act('ec_confirm_reference', { p_id: r.id, p_note: note }, `${r.id} confirmed for one year.`)) { setOpen(false); setNote('') }
            }}>
              <label style={{ fontSize: '11px', color: '#5B6B7F' }}>
                Version checked, and what changed
                <textarea required minLength={10} rows={3} value={note} onChange={ev => setNote(ev.target.value)} style={{ ...field, width: '190px', display: 'block', margin: '4px 0 6px' }} />
              </label>
              <button type="submit" style={btn} disabled={busy}>Confirm</button>{' '}
              <button type="button" style={btn} onClick={() => setOpen(false)}>Cancel</button>
            </form>
          )}
      </td>
    </>
  )
}
