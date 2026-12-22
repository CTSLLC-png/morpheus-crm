import { useRef, useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DEFAULTS, STEPS } from '../engine'
import { font } from '../theme'
import { Btn, Chip, Chips, Notice, Page, T } from '../ui'

function Select({ label, options, value, onChange, colors: c }) {
  const [show, setShow] = useState(false)
  const now = options.find((o) => o[0] === value)
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${now ? now[1] : 'not chosen'}`} onPress={() => setShow(true)}
        style={[s.input, { borderColor: c.muted, backgroundColor: c.surface }]}>
        <T color={now ? c.ink : c.muted}>{now ? now[1] : 'Choose…'}</T>
      </Pressable>
      <Modal visible={show} animationType="slide" onRequestClose={() => setShow(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={s.modalHead}><T v="h2" style={{ flex: 1 }}>{label}</T><Btn label="Close" onPress={() => setShow(false)} /></View>
          <FlatList data={options} keyExtractor={(o) => o[0]} renderItem={({ item: [v, text] }) => (
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: v === value }} onPress={() => { onChange(v); setShow(false) }}
              style={[s.option, { borderColor: c.line, backgroundColor: v === value ? c.accentSoft : c.surface }]}>
              <T>{text}</T>
            </Pressable>
          )} />
        </SafeAreaView>
      </Modal>
    </>
  )
}

export default function Screener({ app }) {
  const c = app.colors
  const [step, setStep] = useState(0)
  const [d, setD] = useState(() => (app.isSample ? { goals: [] } : { ...app.intake }))
  const [err, setErr] = useState(null)
  const scroll = useRef(null)
  const st = STEPS[step]
  const last = step === STEPS.length - 1
  const set = (id, v) => { setErr(null); setD((x) => ({ ...x, [id]: v })) }

  function move(to) { setErr(null); setStep(to); scroll.current?.scrollTo({ y: 0, animated: false }) }
  function next() {
    if (step === 0 && !(Number.isInteger(d.age) && d.age >= 16 && d.age <= 110 && d.state)) {
      setErr('Enter your age (16 to 110) and choose your state to continue.'); return
    }
    if (!last) { move(step + 1); return }
    const given = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '' && v != null))
    app.finishScreener({ ...DEFAULTS, ...given })
  }

  const input = (f) => {
    const v = d[f.id]
    if (f.type === 'select') return <Select label={f.label} options={f.options} value={v} onChange={(x) => set(f.id, x)} colors={c} />
    if (f.type === 'seg') return <Chips>{f.options.map(([o, l]) => <Chip key={o} role="radio" label={l} on={v === o} onPress={() => set(f.id, o)} />)}</Chips>
    if (f.type === 'multi') {
      const cur = v || []
      return <Chips>{f.options.map(([o, l]) => <Chip key={o} role="checkbox" label={l} on={cur.includes(o)} onPress={() => set(f.id, cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o])} />)}</Chips>
    }
    const num = f.type === 'number'
    return (
      <TextInput accessibilityLabel={f.label} value={v == null ? '' : String(v)} placeholder={f.placeholder} placeholderTextColor={c.muted}
        keyboardType={num ? 'number-pad' : 'numbers-and-punctuation'} maxLength={num ? 3 : 80}
        onChangeText={(x) => set(f.id, num ? (x.replace(/\D/g, '') === '' ? '' : Number(x.replace(/\D/g, ''))) : x)}
        style={[s.input, s.text, { borderColor: c.muted, backgroundColor: c.surface, color: c.ink }]} />
    )
  }

  return (
    <Page scrollRef={scroll} eyebrow={`Screener, step ${step + 1} of ${STEPS.length}`} title={st.title} intro={st.intro}>
      <View style={s.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {STEPS.map((x, i) => <View key={x.title} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? c.accent : c.line }} />)}
      </View>
      {st.fields.filter((f) => !f.showIf || f.showIf(d)).map((f) => (
        <View key={f.id} style={{ gap: 8 }}>
          <T v="label">{f.label}</T>
          {f.help ? <T v="small" color={c.muted}>{f.help}</T> : null}
          {input(f)}
        </View>
      ))}
      {err ? <Notice tone="crit">{err}</Notice> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        <Btn label="Back" onPress={() => (step ? move(step - 1) : app.back())} />
        <Btn kind="primary" label={last ? 'See my plan' : 'Continue'} onPress={next} style={{ flex: 1 }} />
      </View>
      {step === 0 ? <T v="small" color={c.muted}>{app.session ? 'Your answers are saved to your account and to this phone.' : "Your answers stay on this phone unless you sign in."}</T> : null}
    </Page>
  )
}

const s = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center', paddingVertical: 10 },
  text: { fontFamily: font.body, fontSize: 16 },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  option: { padding: 16, borderBottomWidth: 1, minHeight: 52 },
  bar: { flexDirection: 'row', gap: 6 },
})
