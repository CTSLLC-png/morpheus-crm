// src/lib/passwordPolicy.js
// Mirrors the Supabase Auth password policy (Authentication → Sign In /
// Providers → Email), set Nov 30, 2026: at least 12 characters with a
// lowercase letter, an uppercase letter, a digit and a symbol. Supabase is
// the enforcer; this only lets forms explain the rule before submitting.
// If the dashboard setting changes, change MIN_LENGTH and the checks here.

export const MIN_LENGTH = 12

export const PASSWORD_HINT =
  `At least ${MIN_LENGTH} characters, with an uppercase letter, a lowercase letter, a number and a symbol.`

/** Returns a plain-language problem with the password, or null if it meets the policy. */
export function passwordProblem(pw) {
  const missing = []
  if (!/[a-z]/.test(pw)) missing.push('a lowercase letter')
  if (!/[A-Z]/.test(pw)) missing.push('an uppercase letter')
  if (!/[0-9]/.test(pw)) missing.push('a number')
  if (!/[^A-Za-z0-9]/.test(pw)) missing.push('a symbol')
  const short = (pw || '').length < MIN_LENGTH
  if (!short && missing.length === 0) return null
  const parts = []
  if (short) parts.push(`at least ${MIN_LENGTH} characters`)
  if (missing.length) parts.push(missing.join(', ').replace(/, ([^,]*)$/, ' and $1'))
  return `Password needs ${parts.join(', plus ')}.`
}

/** Turns Supabase's weak_password error into the same plain-language message. */
export function friendlyAuthError(err, pw) {
  const text = err?.message || ''
  if (err?.code === 'weak_password' || /weak|at least \d+ characters|should contain/i.test(text)) {
    return passwordProblem(pw || '') || PASSWORD_HINT
  }
  return text
}
