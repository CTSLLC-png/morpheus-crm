import { AppState, Platform } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import { secure } from './storage'
import { SITE, SUPABASE_KEY, SUPABASE_URL } from './config'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: secure, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
})

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}

const CONTENT_KEYS = ['ageBands', 'vehicles', 'trusts', 'insurance', 'leverage', 'funeral']
const EMPLOYMENT = ['w2', 'self-employed', 'both', 'retired', 'unemployed', 'student']

export async function hasAccess(uid) {
  const { data, error } = await supabase.rpc('has_access', { uid })
  if (error) throw error
  return data === true
}

/** Latest published guides, or null. The database returns paid rows only to buyers. */
export async function loadContent() {
  const { data, error } = await supabase
    .from('lp_content_versions')
    .select('content_key, body, published_at')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
  if (error) throw error
  const out = {}
  for (const row of data ?? []) if (!(row.content_key in out)) out[row.content_key] = row.body
  return CONTENT_KEYS.every((k) => out[k]) ? out : null
}

export async function loadIntake(uid) {
  const { data, error } = await supabase
    .from('lp_intakes')
    .select('answers')
    .eq('user_id', uid)
    .is('family_member_id', null)
    .eq('is_current', true)
    .maybeSingle()
  if (error) throw error
  return data?.answers ?? null
}

export async function saveIntake(uid, d) {
  const { error } = await supabase.from('lp_intakes').insert({
    user_id: uid,
    answers: d,
    state: String(d.state || '').toUpperCase(),
    age: Number(d.age),
    marital_status: d.maritalStatus || null,
    employment: EMPLOYMENT.includes(d.employment) ? d.employment : null,
    faith_tradition: d.faithTradition || null,
  })
  if (error) throw error
}

// Email links open the website, which already handles confirming an account and
// choosing a new password. The person then signs in here.
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { signup_source: 'legacy-path' }, emailRedirectTo: `${SITE}/app` },
  })
  if (error) throw error
  return data
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function sendReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${SITE}/reset-password` })
  if (error) throw error
}

/** Returns a Stripe Checkout address, or 'owned' when the account already has access. */
export async function checkoutUrl() {
  const { data, error } = await supabase.functions.invoke('create-checkout', { body: {} })
  if (error?.context?.status === 409) return 'owned'
  if (error || !data?.url) throw new Error('Checkout is unavailable right now. Please try again in a minute.')
  return data.url
}

export async function deleteAccount() {
  const { error } = await supabase.functions.invoke('lp-delete-account', { body: { confirm: 'DELETE' } })
  if (error) throw error
}
