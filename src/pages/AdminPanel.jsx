// src/pages/AdminPanel.jsx
// ── Nguzo OS — Staff Admin Panel (Sprint 3) ─────────────────
// Super admin only. Create participant and trainer accounts,
// manage staff profiles, view system stats.

import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase.js'
import { MIN_LENGTH, PASSWORD_HINT, passwordProblem } from '../lib/passwordPolicy.js'
import { SITE_HOST } from '../lib/site.js'
import { RadioCard } from '../components/a11y.jsx'

// auth.users app_metadata role -> what a human should read.
const ROLE_LABEL = {
  super_admin: 'Super admin',
  trainer:     'Trainer',
  participant: 'Participant',
}
import { useAuth } from '../hooks/useAuth.jsx'

const ROLES = [
  { value: 'participant', label: 'Participant',  desc: 'Self-service portal, practice calls' },
  { value: 'trainer',     label: 'Trainer',      desc: 'Manage cohorts, run sessions, score calls' },
  { value: 'super_admin', label: 'Super Admin',  desc: 'Full access including this panel' },
  // A partner is not staff and gets no staff_profiles row. What they can see
  // comes from the cohorts granted in Partner access, nothing else.
  { value: 'vendor',      label: 'Partner',      desc: 'View-only, limited to the cohorts you grant' },
]

const PROGRAM_SOURCES = [
  'LDSS Albany',
  'LDSS Schenectady',
  'Reentry / Incarcerated',
  'Direct Enrollment',
]

export default function AdminPanel() {
  const { user } = useAuth()
  const [tab, setTab]         = useState('accounts')
  const [staff, setStaff]     = useState([])
  const [staffError, setStaffError] = useState(null)
  const [authUsers, setAuthUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError]     = useState(null)
  const [success, setSuccess] = useState(null)

  const [form, setForm] = useState({
    email:          '',
    password:       '',
    role:           'participant',
    full_name:      '',
    title:          '',
    program_source: 'LDSS Albany',
  })

  useEffect(() => {
    loadStaff()
  }, [])

  async function loadStaff() {
    setLoading(true)
    setStaffError(null)
    try {
      // The account email lives in auth.users, which the Data API does not
      // expose — embedding it from staff_profiles 400s. staff_directory() is
      // the server-side join, restricted to super admins.
      const { data, error } = await supabase.rpc('staff_directory')
      if (error) throw error
      setStaff(data ?? [])
    } catch(e) {
      // Never fall through to the empty state on a failed read: "no staff
      // exist" and "we could not ask" must not look the same to an admin.
      console.error('[admin] staff directory failed:', e)
      setStaffError(e.message ?? 'Could not load the staff directory.')
      setStaff([])
    } finally {
      setLoading(false)
    }
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function handleCreate(e) {
    e.preventDefault()
    setCreating(true)
    setError(null)
    setSuccess(null)
    const problem = passwordProblem(form.password)
    if (problem) { setError(problem); setCreating(false); return }

    try {
      // Call the Supabase Edge Function to create user
      // (bypasses anon key restriction on auth.admin)
      const { data, error: fnErr } = await supabase.functions.invoke('create-morpheus-user', {
        body: {
          email:          form.email,
          password:       form.password,
          role:           form.role,
          full_name:      form.full_name,
          title:          form.title || null,
          program_source: form.role === 'participant' ? form.program_source : null,
        },
      })

      if (fnErr) {
        // Surface the real error from the function body instead of the
        // generic "Edge Function returned a non-2xx status code".
        let msg = fnErr.message
        try {
          const ctx = await fnErr.context.json()
          if (ctx?.error) msg = ctx.error
        } catch { /* keep the generic message */ }
        throw new Error(msg)
      }
          if (data?.error) throw new Error(data.error)

      setSuccess(
        `${ROLES.find(r => r.value === form.role)?.label ?? 'Account'} account created for ${form.email}` +
        (form.role === 'participant' ? ` · CTS ID: ${data.cts_id}` : '') +
        // A partner account is inert until it is attached to an organisation
        // and granted cohorts, so say so rather than letting it look finished.
        (form.role === 'vendor'
          ? ' · Next: attach it to a partner organisation and grant cohorts in Partner access.'
          : '')
      )
      setForm({ email:'', password:'', role:'participant', full_name:'', title:'', program_source:'LDSS Albany' })
      // Only staff appear in the staff directory; a partner has no profile row.
      if (form.role === 'trainer' || form.role === 'super_admin') loadStaff()
    } catch(e) {
      setError(e.message)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div style={s.page}>
      <div style={s.headerRow}>
        <div>
          <h1 style={s.title}>Admin panel</h1>
          <p style={s.sub}>Create accounts, manage staff, view system status.</p>
        </div>
        <div style={s.adminBadge}>Super admin</div>
      </div>

      <div style={s.tabRow}>
        {[
          { key:'accounts', label:'Create account' },
          { key:'staff',    label:'Staff directory' },
          { key:'system',   label:'System status' },
        ].map(t => (
          <button key={t.key}
            style={{ ...s.tab, ...(tab === t.key ? s.tabActive : {}) }}
            onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Create account ── */}
      {tab === 'accounts' && (
        <div style={s.card}>
          <div style={s.cardTitle}>Create Nguzo account</div>

          {/* Role selector */}
          <div role="radiogroup" aria-label="Account type"
            style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:'10px', marginBottom:'20px' }}>
            {ROLES.map(r => (
              <RadioCard key={r.value}
                name="account-role"
                value={r.value}
                checked={form.role === r.value}
                onChange={v => set('role', v)}
                style={{ ...s.roleCard, ...(form.role === r.value ? s.roleCardActive : {}) }}>
                <div style={s.roleLabel}>{r.label}</div>
                <div style={s.roleDesc}>{r.desc}</div>
              </RadioCard>
            ))}
          </div>

          <form onSubmit={handleCreate} style={s.form}>
            <div style={s.formGrid}>
              <div style={s.fg}>
                <label style={s.label} htmlFor="adminpanel-full-name">Full name <span style={s.req}>*</span></label>
                <input id="adminpanel-full-name" style={s.input} required value={form.full_name}
                  onChange={e => set('full_name', e.target.value)}
                  placeholder="First and last name" />
              </div>
              {/* Staff only: a job title lands on staff_profiles, and a partner
                  has no such row, so offering the field would collect input
                  the server discards. */}
              {(form.role === 'trainer' || form.role === 'super_admin') && (
                <div style={s.fg}>
                  <label style={s.label} htmlFor="adminpanel-job-title">Job title</label>
                  <input id="adminpanel-job-title" style={s.input} value={form.title}
                    onChange={e => set('title', e.target.value)}
                    placeholder="e.g. Lead Trainer" />
                </div>
              )}
              {form.role === 'participant' && (
                <div style={s.fg}>
                  <label style={s.label} htmlFor="adminpanel-program-source">Program source <span style={s.req}>*</span></label>
                  <select id="adminpanel-program-source" style={s.input} value={form.program_source}
                    onChange={e => set('program_source', e.target.value)}>
                    {PROGRAM_SOURCES.map(p => <option key={p}>{p}</option>)}
                  </select>
                </div>
              )}
              <div style={s.fg}>
                <label style={s.label} htmlFor="adminpanel-email-address">Email address <span style={s.req}>*</span></label>
                <input id="adminpanel-email-address" style={s.input} type="email" required value={form.email}
                  onChange={e => set('email', e.target.value)}
                  placeholder="user@example.com" />
              </div>
              <div style={s.fg}>
                <label style={s.label} htmlFor="adminpanel-temporary-password">Temporary password <span style={s.req}>*</span></label>
                <input id="adminpanel-temporary-password" style={s.input} type="password" required minLength={MIN_LENGTH} title={PASSWORD_HINT}
                  value={form.password}
                  onChange={e => set('password', e.target.value)}
                  placeholder={`Min ${MIN_LENGTH} characters`} />
              </div>
            </div>

            {error   && <div style={s.errorBox}>{error}</div>}
            {success && <div style={s.successBox}>{success}</div>}

            <div style={{ display:'flex', gap:'10px', marginTop:'4px' }}>
              <button type="submit" style={s.btnPrimary} disabled={creating}>
                {creating ? 'Creating…' : `Create ${form.role === 'participant' ? 'participant' : 'staff'} account`}
              </button>
            </div>

            <div style={s.hint}>
              {form.role === 'participant'
                ? 'A CTS ID will be auto-generated. The participant should change their password on first login.'
                : 'Staff account will have access to the trainer or admin portal immediately after creation.'}
            </div>
          </form>
        </div>
      )}

      {/* ── Staff directory ── */}
      {tab === 'staff' && (
        <div style={s.card}>
          <div style={s.cardTitle}>Staff directory ({staff.length})</div>
          {loading ? (
            <div style={{ color:'var(--color-text-tertiary)', fontSize:'13px' }}>Loading staff…</div>
          ) : (
            <div style={s.staffList}>
              {staff.map(sp => (
                <div key={sp.id} style={s.staffRow}>
                  <div style={s.staffAvatar}>
                    {sp.full_name.split(' ').map(n => n[0]).join('').slice(0,2)}
                  </div>
                  <div style={s.staffInfo}>
                    <div style={s.staffName}>{sp.full_name}</div>
                    <div style={s.staffMeta}>
                      {[sp.title, sp.email].filter(Boolean).join('  ·  ')}
                    </div>
                  </div>
                  <div style={{ display:'flex', gap:'8px', alignItems:'center' }}>
                    <span style={s.staffBadge}>{ROLE_LABEL[sp.role] ?? 'No role set'}</span>
                  </div>
                </div>
              ))}
              {staffError && (
                <div style={{ color:'#993C1D', fontSize:'13px', lineHeight:'1.6' }}>
                  Could not load the staff directory: {staffError}
                </div>
              )}
              {!staffError && staff.length === 0 && (
                <div style={{ color:'var(--color-text-tertiary)', fontSize:'13px', fontStyle:'italic' }}>
                  No staff profiles yet. Create accounts using the &ldquo;Create account&rdquo; tab.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── System status ── */}
      {tab === 'system' && (
        <div style={s.card}>
          <div style={s.cardTitle}>System configuration</div>
          <SystemStatus />
        </div>
      )}
    </div>
  )
}

function SystemStatus() {
  const [status, setStatus] = useState(null)

  useEffect(() => {
    async function check() {
      const start = Date.now()
      try {
        const { data, error } = await supabase
          .from('score_matrix_weights')
          .select('id')
          .limit(1)
        const latency = Date.now() - start
        setStatus({
          db: error ? 'error' : 'ok',
          latency,
          apiKey: await fetch('/api/claude').then(r => r.status === 405).catch(() => false),
          supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || 'ymavrmekxiwdphdyteau.supabase.co').replace('https://','').split('.')[0],
        })
      } catch {
        setStatus({ db: 'error', latency: null, apiKey: false })
      }
    }
    check()
  }, [])

  if (!status) return <div style={{ fontSize:'13px', color:'var(--color-text-tertiary)' }}>Checking connections…</div>

  const checks = [
    { label: 'Supabase DB',        ok: status.db === 'ok',  detail: status.db === 'ok' ? `${status.latency}ms latency` : 'Connection failed' },
    { label: 'AI gateway (/api/claude)', ok: status.apiKey,  detail: status.apiKey ? 'Serverless proxy live (key server-side)' : 'Gateway unreachable' },
    { label: 'Supabase project',   ok: !!status.supabaseUrl, detail: status.supabaseUrl ?? 'Not configured' },
    { label: 'App domain',         ok: true,                 detail: window.location.host },
  ]

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
      {checks.map(c => (
        <div key={c.label} style={{ display:'flex', alignItems:'center', gap:'12px', padding:'10px 14px', background:'var(--color-background-secondary)', borderRadius:'10px' }}>
          <div style={{ width:'8px', height:'8px', borderRadius:'50%', background: c.ok ? '#27C080' : '#E24B4A', flexShrink:0 }} />
          <span style={{ fontSize:'13px', fontWeight:500, color:'var(--color-text-primary)', flex:1 }}>{c.label}</span>
          <span style={{ fontSize:'12px', color:'var(--color-text-tertiary)', fontFamily:'monospace' }}>{c.detail}</span>
        </div>
      ))}
      <div style={{ marginTop:'8px', fontSize:'12px', color:'var(--color-text-tertiary)', lineHeight:'1.6' }}>
        Nguzo OS v1.0 · Sprint 3 complete · {SITE_HOST}
      </div>
    </div>
  )
}

const s = {
  page:       { maxWidth:'800px', fontFamily:"'DM Sans', sans-serif" },
  headerRow:  { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'18px' },
  title:      { fontSize:'20px', fontWeight:500, color:'var(--color-text-primary)', marginBottom:'3px' },
  sub:        { fontSize:'13px', color:'var(--color-text-secondary)' },
  adminBadge: { fontSize:'11px', fontWeight:600, padding:'4px 12px', borderRadius:'20px', background:'#EEEDFE', color:'#3C3489', letterSpacing:'0.04em' },
  tabRow:     { display:'flex', gap:'2px', marginBottom:'14px', background:'var(--color-background-secondary)', borderRadius:'10px', padding:'3px', width:'fit-content' },
  tab:        { padding:'6px 16px', border:'none', borderRadius:'8px', background:'transparent', color:'var(--color-text-secondary)', fontSize:'13px', fontWeight:500, cursor:'pointer', fontFamily:"'DM Sans', sans-serif" },
  tabActive:  { background:'var(--color-background-primary)', color:'var(--color-text-primary)', boxShadow:'0 1px 3px rgba(0,0,0,0.08)' },
  card:       { background:'var(--color-background-primary)', border:'1px solid #CBD8E6', borderRadius:'16px', padding:'22px' },
  cardTitle:  { fontSize:'11px', fontWeight:600, color:'var(--color-text-secondary)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'16px' },
  roleCard:   { border:'1px solid #CBD8E6', borderRadius:'10px', padding:'12px 14px', cursor:'pointer', transition:'all 0.15s' },
  roleCardActive: { border:'1.5px solid #0D1B2A', background:'var(--color-background-secondary)' },
  roleLabel:  { fontSize:'13px', fontWeight:600, color:'var(--color-text-primary)', marginBottom:'3px' },
  roleDesc:   { fontSize:'11px', color:'var(--color-text-tertiary)', lineHeight:'1.4' },
  form:       { display:'flex', flexDirection:'column', gap:'14px' },
  formGrid:   { display:'grid', gridTemplateColumns:'1fr 1fr', gap:'14px' },
  fg:         { display:'flex', flexDirection:'column', gap:'5px' },
  label:      { fontSize:'11px', fontWeight:600, color:'var(--color-text-secondary)', textTransform:'uppercase', letterSpacing:'0.06em' },
  req:        { color:'#993C1D' },
  input:      { padding:'9px 11px', border:'1px solid #CBD8E6', borderRadius:'8px', fontSize:'13px', fontFamily:"'DM Sans', sans-serif", color:'var(--color-text-primary)', background:'var(--color-background-primary)', width:'100%' },
  btnPrimary: { padding:'9px 20px', border:'none', borderRadius:'8px', background:'#0D1B2A', color:'#fff', fontSize:'13px', fontWeight:500, cursor:'pointer', fontFamily:"'DM Sans', sans-serif", width:'fit-content' },
  errorBox:   { background:'#FAECE7', color:'#993C1D', borderRadius:'8px', padding:'10px 14px', fontSize:'13px', lineHeight:'1.5' },
  successBox: { background:'#E1F5EE', color:'#0F6E56', borderRadius:'8px', padding:'10px 14px', fontSize:'13px', lineHeight:'1.5', fontWeight:500 },
  hint:       { fontSize:'11px', color:'var(--color-text-tertiary)', lineHeight:'1.6', marginTop:'4px' },
  staffList:  { display:'flex', flexDirection:'column', gap:'8px' },
  staffRow:   { display:'flex', alignItems:'center', gap:'12px', padding:'10px 14px', background:'var(--color-background-secondary)', borderRadius:'10px' },
  staffAvatar:{ width:'36px', height:'36px', borderRadius:'50%', background:'#0D1B2A', color:'#5DCAA5', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'12px', fontWeight:600, flexShrink:0, fontFamily:'monospace' },
  staffInfo:  { flex:1 },
  staffName:  { fontSize:'13px', fontWeight:500, color:'var(--color-text-primary)' },
  staffMeta:  { fontSize:'11px', color:'var(--color-text-tertiary)', marginTop:'2px' },
  staffBadge: { fontSize:'10px', fontWeight:600, padding:'2px 9px', borderRadius:'10px', background:'#E6F1FB', color:'#0C447C' },
}
