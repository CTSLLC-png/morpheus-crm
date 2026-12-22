// Same rule as the website (src/lib/passwordPolicy.js). Supabase enforces it.
export const MIN_LENGTH = 12
export const PASSWORD_HINT =
  `At least ${MIN_LENGTH} characters, with an uppercase letter, a lowercase letter, a number and a symbol.`

export function passwordProblem(pw) {
  const missing = []
  if (!/[a-z]/.test(pw)) missing.push('a lowercase letter')
  if (!/[A-Z]/.test(pw)) missing.push('an uppercase letter')
  if (!/[0-9]/.test(pw)) missing.push('a number')
  if (!/[^A-Za-z0-9]/.test(pw)) missing.push('a symbol')
  const parts = []
  if (pw.length < MIN_LENGTH) parts.push(`at least ${MIN_LENGTH} characters`)
  if (missing.length) parts.push(missing.join(', ').replace(/, ([^,]*)$/, ' and $1'))
  return parts.length ? `Password needs ${parts.join(', plus ')}.` : null
}
