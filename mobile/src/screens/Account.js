import { useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import Constants from 'expo-constants'
import { SITE, SUPPORT_EMAIL } from '../config'
import { deleteAccount, sendReset, signIn, signUp } from '../api'
import { PASSWORD_HINT, passwordProblem } from '../password'
import { font } from '../theme'
import { Btn, Card, LinkText, Notice, Page, Pill, T, open } from '../ui'

const TITLES = { signup: 'Create your free account', signin: 'Sign in', reset: 'Reset your password' }

export function Auth({ app, params }) {
  const c = app.colors
  const [mode, setMode] = useState(params?.mode || 'signup')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [err, setErr] = useState(null)
  const swap = (m) => { setMode(m); setErr(null); setMsg(null) }

  async function submit() {
    setErr(null); setMsg(null)
    const to = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(to)) { setErr('Enter a valid email address.'); return }
    if (mode === 'signup') { const p = passwordProblem(pw); if (p) { setErr(p); return } }
    if (mode === 'signin' && !pw) { setErr('Enter your password.'); return }
    setBusy(true)
    try {
      if (mode === 'signup') {
        const data = await signUp(to, pw)
        if (!data.session) { setMode('signin'); setMsg(`We sent a confirmation link to ${to}. Open it, then come back here and sign in.`) }
      } else if (mode === 'signin') await signIn(to, pw)
      else { await sendReset(to); setMsg('If that email has an account, a reset link is on its way. Choose a new password there, then sign in here.') }
    } catch (e) {
      const t = e?.message || ''
      setErr(/invalid login/i.test(t) ? "That email and password don't match. Try again or reset your password."
        : /not confirmed/i.test(t) ? 'Open the confirmation link we emailed you, then sign in.'
        : e?.code === 'weak_password' ? PASSWORD_HINT
        : /network|fetch/i.test(t) ? "We couldn't connect. Check your internet and try again." : t || 'Something went wrong. Please try again.')
    } finally { setBusy(false) }
  }

  const field = [s.input, { borderColor: c.muted, backgroundColor: c.surface, color: c.ink }]
  return (
    <Page title={TITLES[mode]} intro={mode === 'signup' ? 'Save your plan and use it on the web and on any phone.' : undefined}>
      {msg ? <Notice>{msg}</Notice> : null}
      <View style={{ gap: 6 }}>
        <T v="label">Email</T>
        <TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" style={field} />
      </View>
      {mode === 'reset' ? null : (
        <View style={{ gap: 6 }}>
          <T v="label">Password</T>
          <TextInput accessibilityLabel="Password" value={pw} onChangeText={setPw} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} textContentType={mode === 'signup' ? 'newPassword' : 'password'} onSubmitEditing={submit} style={field} />
          <LinkText label={show ? 'Hide password' : 'Show password'} onPress={() => setShow(!show)} />
          {mode === 'signup' ? <T v="small" color={c.muted}>{PASSWORD_HINT}</T> : null}
        </View>
      )}
      {err ? <Notice tone="crit">{err}</Notice> : null}
      <Btn kind="primary" busy={busy} label={{ signup: 'Create account', signin: 'Sign in', reset: 'Send reset link' }[mode]} onPress={submit} />
      {mode === 'signin' ? null : <Btn label="I already have an account" onPress={() => swap('signin')} />}
      {mode === 'signup' ? null : <Btn label="Create an account" onPress={() => swap('signup')} />}
      {mode === 'signin' ? <Btn label="Forgot password?" onPress={() => swap('reset')} /> : null}
      {mode === 'signup' ? <T v="small" color={c.muted}>By creating an account you agree to the Terms and Privacy Policy, linked below. Accounts are for adults.</T> : null}
      <Legal />
    </Page>
  )
}

const Legal = () => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
    <LinkText url={`${SITE}/terms`} label="Terms" /><LinkText url={`${SITE}/privacy`} label="Privacy" /><LinkText url={`${SITE}/refunds`} label="Refunds" />
  </View>
)

export function Account({ app }) {
  const c = app.colors
  const [step, setStep] = useState(null)
  const [err, setErr] = useState(null)
  async function remove() {
    setStep('busy'); setErr(null)
    try { await deleteAccount(); await app.signOut('Your account was deleted.') }
    catch { setStep('ask'); setErr(`We couldn't delete your account just now. Try again, or email ${SUPPORT_EMAIL} from your account's address and we'll do it for you.`) }
  }
  return (
    <Page title="Account">
      {app.session ? (
        <>
          <Card>
            <T v="label">{app.session.user.email}</T>
            <Pill tone={app.access ? 'good' : 'neutral'} label={app.access ? 'Lifetime access' : 'Free account'} />
            {app.access ? null : <Btn label="Check my access" onPress={app.refresh} busy={app.loading} />}
            <Btn label="Sign out" onPress={() => app.signOut()} />
          </Card>
          <Card>
            <T v="h3">Delete account</T>
            {step ? (
              <>
                <T>This permanently deletes your sign-in, screener answers and plan, and ends any lifetime access. We keep only purchase records that tax law requires. It can&apos;t be undone.</T>
                {err ? <Notice tone="crit">{err}</Notice> : null}
                <Btn kind="danger" label="Delete my account permanently" busy={step === 'busy'} onPress={remove} />
                <Btn label="Keep my account" disabled={step === 'busy'} onPress={() => { setStep(null); setErr(null) }} />
              </>
            ) : <Btn kind="danger" label="Delete my account…" onPress={() => setStep('ask')} />}
          </Card>
        </>
      ) : (
        <Card>
          <T>Sign in to save your plan and open the guides you own.</T>
          <Btn kind="primary" label="Sign in" onPress={() => app.go('auth', { mode: 'signin' })} />
          <Btn label="Create a free account" onPress={() => app.go('auth', { mode: 'signup' })} />
        </Card>
      )}
      {app.isSample ? null : <Btn label="Update my screener answers" onPress={() => app.go('screener')} />}
      <Card>
        <T v="h3">Education only</T>
        <T v="small">Legacy Path teaches general financial concepts. It is not investment, insurance, tax or legal advice, and Certified Training Standards LLC is not a registered investment adviser, broker-dealer or licensed insurance producer. Laws and limits change and vary by state; confirm with a licensed professional before acting.</T>
      </Card>
      <Btn label="Email support" onPress={() => open(`mailto:${SUPPORT_EMAIL}?subject=Legacy%20Path%20app`)} />
      <Legal />
      <T v="small" color={c.muted}>{`Certified Training Standards LLC, 418 Broadway Ste 8N, Albany, NY 12207\nVersion ${Constants.expoConfig?.version || ''}`}</T>
    </Page>
  )
}
const s = StyleSheet.create({ input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, fontFamily: font.body, fontSize: 16 } })
