import { useState } from 'react'
import { StyleSheet, TextInput } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { TOPICS } from '../engine'
import { askUrl } from '../ask'
import { font } from '../theme'
import { Btn, Chip, Chips, Notice, Page, T, open } from '../ui'

export default function Ask({ app }) {
  const c = app.colors
  const [q, setQ] = useState('')
  const [share, setShare] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = q.trim()
  return (
    <Page title="Ask anything, in plain language" intro="Your question opens in Claude, a separate AI assistant made by Anthropic. You'll need a free Claude account.">
      <TextInput accessibilityLabel="Your question" multiline value={q} onChangeText={(x) => { setQ(x); setCopied(false) }} placeholder="Type a question, or pick one below" placeholderTextColor={c.muted} maxLength={1000}
        style={[s.box, { borderColor: c.muted, backgroundColor: c.surface, color: c.ink }]} />
      <Chips>{TOPICS.map((t) => <Chip key={t} label={t} onPress={() => { setQ(t); setCopied(false) }} />)}</Chips>
      {app.isSample ? null : (
        <>
          <Chip role="checkbox" on={share} label={share ? 'Including my general profile' : 'Include my general profile'} onPress={() => setShare(!share)} />
          <T v="small" color={c.muted}>If included, Claude sees your age, state, relationship status, children&apos;s ages and goals. Never your name, email or money answers.</T>
        </>
      )}
      <Btn kind="primary" label="Open in Claude ↗" disabled={!text} onPress={() => open(askUrl(text, share && !app.isSample ? app.intake : null))} />
      <Btn label={copied ? 'Copied' : 'Copy question'} disabled={!text} onPress={async () => { await Clipboard.setStringAsync(text); setCopied(true) }} />
      <Notice>AI can be wrong or out of date. Check figures at the source, and talk to a licensed professional before buying a policy, moving retirement money or signing legal documents.</Notice>
    </Page>
  )
}
const s = StyleSheet.create({ box: { minHeight: 110, borderWidth: 1, borderRadius: 12, padding: 14, fontFamily: font.body, fontSize: 16, lineHeight: 23, textAlignVertical: 'top' } })
