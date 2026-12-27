// src/modules/empowercare/Learners.jsx
// Enrollment, scoring, hours and credentials for EmpowerCare learners.

import { useState } from 'react'
import { verifyCredential } from '../../lib/edu.js'
import { generateEduCertificatePDF } from '../../lib/educert.js'
import { Pill, styles } from '../common/ModuleFrame.jsx'
import { btn, btnDark, field, when } from './ui.js'

const STATE = {
  WEEK_ONE_ACTIVE: ['Week One', 'info'], WEEK_TWO_BLOCKED: ['Week Two blocked', 'bad'], WEEK_TWO_ACTIVE: ['Week Two', 'info'],
  FINAL_PENDING: ['Finals', 'warn'], CERTIFIED: ['Certified', 'good'], COHORT_EXIT: ['Exited', 'neutral'], REFRESH_DUE: ['Refresh due', 'warn'],
}
const label = { fontSize: '11px', color: '#5B6B7F', display: 'flex', flexDirection: 'column', gap: '4px' }
const card = { ...styles.card, padding: '14px 18px', marginBottom: '10px' }

export function EnrollCard({ data, busy, act }) {
  const [who, setWho] = useState('')
  const [cohort, setCohort] = useState('')
  const [policy, setPolicy] = useState('')
  const [basis, setBasis] = useState('')
  const person = data.candidates.find(c => c.id === who)
  if (!data.candidates.length) return null

  async function submit(ev) {
    ev.preventDefault()
    const ok = person.eligible
      ? await act('ec_enroll', { p_participant_id: who, p_cohort_id: cohort || null, p_retention_policy_id: policy || null }, `${person.name} is enrolled.`)
      : await act('ec_grant_waiver', { p_participant_id: who, p_basis: basis }, `Waiver recorded. ${person.name} can now be enrolled.`)
    if (ok) { setBasis(''); if (person.eligible) setWho('') }
  }

  return (
    <form style={card} onSubmit={submit}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label style={label}>Participant
          <select required value={who} onChange={e => setWho(e.target.value)} style={field}>
            <option value="">Choose…</option>
            {data.candidates.map(c => <option key={c.id} value={c.id}>{c.name}{c.eligible ? '' : ' (not eligible yet)'}</option>)}
          </select>
        </label>
        {person?.eligible && (
          <>
            <label style={label}>Cohort
              <select value={cohort} onChange={e => setCohort(e.target.value)} style={field}>
                <option value="">None</option>
                {data.cohorts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label style={label}>Record retention
              <select value={policy} onChange={e => setPolicy(e.target.value)} style={field}>
                <option value="">Not set</option>
                {data.policies.map(p => <option key={p.id} value={p.id}>{p.name} ({p.years} years)</option>)}
              </select>
            </label>
          </>
        )}
        {person && !person.eligible && (
          <label style={{ ...label, flex: 1, minWidth: '240px' }}>Prior experience the waiver is based on
            <input required minLength={10} value={basis} onChange={e => setBasis(e.target.value)} style={field} />
          </label>
        )}
        <button type="submit" style={btnDark} disabled={busy || !person}>{person && !person.eligible ? 'Grant waiver' : 'Enroll'}</button>
      </div>
      {person && !person.eligible && (
        <div style={{ fontSize: '12px', color: '#5B6B7F', marginTop: '10px' }}>
          {person.name} has no active ClearCall CSR credential. Issue that first, or record a prior-experience waiver.
        </div>
      )}
    </form>
  )
}

export function LearnerCard({ learner, assessments, busy, act }) {
  const [open, setOpen] = useState(false)
  const [scoring, setScoring] = useState(null) // assessment key
  const passed = learner.assessments.filter(a => a.passed).length
  const total = learner.assessments.length
  const [stateText, tone] = STATE[learner.state] ?? [learner.state, 'neutral']
  const cred = learner.credential
  const panel = `ec-learner-${learner.id}`

  async function certificate() {
    // The public record is what the certificate must match.
    const c = await verifyCredential(cred.code)
    if (c) generateEduCertificatePDF(c)
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}
          style={{ ...btn, border: 'none', padding: 0, fontSize: '14px', flex: 1, textAlign: 'left' }}>
          <span aria-hidden="true">{open ? '▾' : '▸'}</span> {learner.name}{' '}
          <span style={{ color: '#5B6B7F', fontWeight: 400, fontSize: '12px' }}>{learner.cts_id}</span>
        </button>
        <Pill tone={tone}>{stateText}</Pill>
        <span style={{ fontSize: '12px', color: '#5B6B7F' }}>{passed}/{total} passed · {Number(learner.hours)} of 40 hours</span>
        {cred
          ? <Pill tone={cred.status === 'ACTIVE' ? 'good' : 'bad'}>{cred.code} {cred.status === 'ACTIVE' ? '' : cred.status.toLowerCase()}</Pill>
          : passed === total && learner.state !== 'COHORT_EXIT' && (
            <button type="button" style={btnDark} disabled={busy} onClick={() => {
              if (window.confirm(`Issue the EmpowerCare credential to ${learner.name}? It becomes publicly verifiable.`))
                act('ec_issue_credential', { p_enrollment_id: learner.id }, code => `Credential ${code} issued to ${learner.name}.`)
            }}>Issue credential</button>
          )}
      </div>

      {open && (
        <div id={panel} style={{ marginTop: '12px', borderTop: '1px solid #E6EDF5' }}>
          {assessments.map(a => {
            const s = learner.assessments.find(x => x.key === a.key)
            if (!s) return null
            return (
              <div key={a.key} style={{ padding: '9px 0', borderBottom: '1px solid #F0F4F8', fontSize: '13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ width: '48px', color: '#5B6B7F' }}>Day {a.day}</span>
                  <span style={{ flex: 1, minWidth: '160px' }}>{a.name} <span style={{ color: '#5B6B7F', fontSize: '12px' }}>· {a.rule}</span></span>
                  {s.passed ? <Pill tone="good">Passed</Pill>
                    : s.locked ? (
                      <>
                        <Pill tone="bad">No tries left</Pill>
                        <button type="button" style={btn} disabled={busy} aria-label={`Give 3 more tries at ${a.name}`}
                          onClick={() => act('ec_grant_attempts', { p_enrollment_id: learner.id, p_assessment_key: a.key }, `${learner.name} has 3 more tries at ${a.name}.`)}>
                          Give 3 more tries
                        </button>
                      </>
                    ) : (
                      <>
                        <span style={{ color: '#5B6B7F', fontSize: '12px' }}>{s.tries_allowed - s.tries_used} tries left</span>
                        {!s.blocked && !cred && (
                          <button type="button" style={btn} aria-label={`Enter score for ${a.name}`} onClick={() => setScoring(scoring === a.key ? null : a.key)}>Enter score</button>
                        )}
                      </>
                    )}
                </div>
                {s.blocked && !s.locked && <div style={{ fontSize: '11.5px', color: '#8A5B12', marginTop: '4px', paddingLeft: '58px' }}>{s.blocked}</div>}
                {scoring === a.key && !s.passed && !s.locked && !s.blocked && (
                  <ScoreForm a={a} busy={busy} onCancel={() => setScoring(null)}
                    onSave={async v => {
                      if (await act('ec_record_attempt', { p_enrollment_id: learner.id, p_assessment_key: a.key, ...v },
                        r => `${a.name}: ${r.passed ? 'passed' : 'not passed'}, ${r.correct} of ${r.items}.`)) setScoring(null)
                    }} />
                )}
              </div>
            )
          })}
          <HoursForm learner={learner} busy={busy} act={act} />
          {cred && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', fontSize: '12px', color: '#5B6B7F' }}>
              Issued {when(cred.issued_at)}, valid through {when(cred.refresh_due)}
              {cred.status === 'ACTIVE' && (
                <>
                  <button type="button" style={btn} onClick={certificate}>Certificate PDF</button>
                  <button type="button" style={{ ...btn, color: '#993C1D', borderColor: '#E8C4B8' }} disabled={busy} onClick={() => {
                    const why = window.prompt(`Why is ${cred.code} being revoked? This cannot be undone.`)
                    if (why) act('ec_revoke_credential', { p_code: cred.code, p_reason: why }, `${cred.code} revoked.`)
                  }}>Revoke</button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ScoreForm({ a, busy, onSave, onCancel }) {
  const [correct, setCorrect] = useState('')
  const [autofail, setAutofail] = useState(false)
  const [reason, setReason] = useState('')
  const n = Number(correct)
  const valid = correct !== '' && Number.isInteger(n) && n >= 0 && n <= a.item_count
  const willPass = valid && !autofail && n / a.item_count >= Number(a.threshold)
  return (
    <form style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', padding: '10px 0 4px 58px' }}
      onSubmit={e => { e.preventDefault(); onSave({ p_correct: n, p_autofail: autofail, p_reason: reason || null }) }}>
      <label style={label}>Correct, out of {a.item_count}
        <input type="number" required min={0} max={a.item_count} step={1} value={correct} onChange={e => setCorrect(e.target.value)} style={{ ...field, width: '110px' }} />
      </label>
      <label style={{ ...label, flexDirection: 'row', alignItems: 'center', paddingBottom: '8px' }}>
        <input type="checkbox" checked={autofail} onChange={e => setAutofail(e.target.checked)} /> Automatic fail
      </label>
      <label style={{ ...label, flex: 1, minWidth: '180px' }}>{autofail ? 'What caused it' : 'Note (optional)'}
        <input required={autofail} value={reason} onChange={e => setReason(e.target.value)} style={field} />
      </label>
      <button type="submit" style={btnDark} disabled={busy || !valid}>{valid ? `Save as ${willPass ? 'passed' : 'not passed'}` : 'Save'}</button>
      <button type="button" style={btn} onClick={onCancel}>Cancel</button>
      <div style={{ flexBasis: '100%', fontSize: '11.5px', color: '#5B6B7F' }}>Saved scores are permanent and use one try.</div>
    </form>
  )
}

function HoursForm({ learner, busy, act }) {
  const [day, setDay] = useState('')
  const [hours, setHours] = useState('')
  return (
    <form style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', marginTop: '12px' }}
      onSubmit={async e => {
        e.preventDefault()
        if (await act('ec_record_attendance', { p_enrollment_id: learner.id, p_on_date: day, p_hours: Number(hours) }, `Hours saved for ${learner.name}.`)) setHours('')
      }}>
      <label style={label}>Date attended <input type="date" required value={day} onChange={e => setDay(e.target.value)} style={field} /></label>
      <label style={label}>Contact hours <input type="number" required min={0} max={12} step={0.25} value={hours} onChange={e => setHours(e.target.value)} style={{ ...field, width: '100px' }} /></label>
      <button type="submit" style={btn} disabled={busy}>Save hours</button>
    </form>
  )
}
