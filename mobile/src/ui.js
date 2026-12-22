import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { useTheme, font } from './theme'

export function T({ v = 'body', color, style, children, ...rest }) {
  const c = useTheme()
  return (
    <Text accessibilityRole={v === 'h1' || v === 'h2' || v === 'h3' ? 'header' : undefined}
      style={[type[v], { color: color || (v === 'muted' || v === 'eyebrow' ? c.muted : c.ink) }, style]} {...rest}>
      {children}
    </Text>
  )
}

/** Text from the rules engine, which marks key words with <b>. */
export function Rich({ text, ...rest }) {
  return (
    <T {...rest}>
      {String(text).split(/(<b>.*?<\/b>)/g).map((s, i) =>
        s.startsWith('<b>') ? <Text key={i} style={{ fontFamily: font.bold }}>{s.slice(3, -4)}</Text> : s)}
    </T>
  )
}

export function Page({ eyebrow, title, intro, children, scrollRef }) {
  return (
    <ScrollView ref={scrollRef} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ gap: 6 }}>
        {eyebrow ? <T v="eyebrow">{eyebrow}</T> : null}
        <T v="h1">{title}</T>
        {intro ? <T v="muted">{intro}</T> : null}
      </View>
      {children}
    </ScrollView>
  )
}

export function Card({ children, style }) {
  const c = useTheme()
  return <View style={[s.card, { backgroundColor: c.surface, borderColor: c.line }, style]}>{children}</View>
}

export function Section({ title, sub, children }) {
  return (
    <View style={{ gap: 12, marginTop: 10 }}>
      <View style={{ gap: 2 }}><T v="h2">{title}</T>{sub ? <T v="muted">{sub}</T> : null}</View>
      {children}
    </View>
  )
}

export function Btn({ label, kind = 'plain', onPress, disabled, busy, style }) {
  const c = useTheme()
  const look = {
    primary: [c.brand, c.brandInk, c.brand], accent: [c.accent, c.accentInk, c.accent],
    danger: [c.surface, c.crit, c.crit], plain: [c.surface, c.ink, c.line],
  }[kind]
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: look[0], borderColor: look[2], opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style]}>
      {busy ? <ActivityIndicator color={look[1]} /> : <Text style={[type.btn, { color: look[1] }]}>{label}</Text>}
    </Pressable>
  )
}

/** Tappable choice or link. role: 'button' | 'radio' | 'checkbox' | 'tab' */
export function Chip({ label, on, onPress, role = 'button' }) {
  const c = useTheme()
  if (!onPress) {
    return <View style={[s.chip, s.chipStatic, { backgroundColor: c.surface2, borderColor: c.surface2 }]}><Text style={[type.chip, { color: c.ink }]}>{label}</Text></View>
  }
  return (
    <Pressable accessibilityRole={role} onPress={onPress}
      accessibilityState={role === 'button' ? undefined : role === 'tab' ? { selected: !!on } : { checked: !!on }}
      style={({ pressed }) => [s.chip, { backgroundColor: on ? c.brand : c.surface, borderColor: on ? c.brand : c.line, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[type.chip, { color: on ? c.brandInk : c.ink }]}>{label}</Text>
    </Pressable>
  )
}
export const Chips = ({ children }) => <View style={s.chips}>{children}</View>

export function Pill({ label, tone = 'neutral' }) {
  const c = useTheme()
  const [bg, fg] = { good: [c.goodSoft, c.good], warn: [c.warnSoft, c.warn], crit: [c.critSoft, c.crit], neutral: [c.surface2, c.muted] }[tone]
  return <View style={[s.pill, { backgroundColor: bg }]}><Text style={[type.pill, { color: fg }]}>{label}</Text></View>
}

export function Notice({ tone, children }) {
  const c = useTheme()
  return <View accessibilityLiveRegion="polite" style={[s.notice, { backgroundColor: tone === 'crit' ? c.critSoft : c.accentSoft }]}>{typeof children === 'string' ? <T v="small">{children}</T> : children}</View>
}

export function Bullets({ items }) {
  const c = useTheme()
  return (
    <View style={{ gap: 8 }}>
      {(items || []).map((x, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={[s.dot, { backgroundColor: c.accent }]} /><T style={{ flex: 1 }}>{x}</T>
        </View>
      ))}
    </View>
  )
}

/** Checklist whose ticks are remembered on this phone. */
export function Checklist({ id, items, checks, onToggle }) {
  const c = useTheme()
  return (
    <View>
      {items.map((x) => {
        const key = `${id}:${x}`
        const on = !!checks[key]
        return (
          <Pressable key={x} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={x} onPress={() => onToggle(key)} style={s.check}>
            <View style={[s.box, { borderColor: on ? c.good : c.muted, backgroundColor: on ? c.good : 'transparent' }]}>
              {on ? <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2.5 7.5 L5.5 10.5 L11.5 3.8" stroke={c.surface} strokeWidth={2} fill="none" strokeLinecap="round" /></Svg> : null}
            </View>
            <T style={{ flex: 1 }} color={on ? c.muted : c.ink}>{x}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Fold({ title, open: start = false, children }) {
  const c = useTheme()
  const [open, setOpen] = useState(start)
  return (
    <View style={[s.card, { backgroundColor: c.surface, borderColor: c.line, padding: 0, gap: 0 }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.fold}>
        <T v="h3" style={{ flex: 1 }}>{title}</T>
        <Svg width={16} height={16} viewBox="0 0 16 16"><Path d={open ? 'M3 10.5 L8 5.5 L13 10.5' : 'M3 5.5 L8 10.5 L13 5.5'} stroke={c.muted} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Pressable>
      {open ? <View style={{ padding: 16, paddingTop: 0, gap: 12 }}>{children}</View> : null}
    </View>
  )
}

export function Fact({ label, children }) {
  if (children == null || children === '') return null
  return <View style={{ gap: 3 }}><T v="label">{label}</T>{typeof children === 'string' ? <T>{children}</T> : children}</View>
}

export const open = (url) => Linking.openURL(url).catch(() => {})
export function LinkText({ url, label, onPress }) {
  const c = useTheme()
  return <Text accessibilityRole="link" onPress={onPress || (() => open(url))} style={[type.small, s.link, { color: c.brand }]}>{label || url}</Text>
}

export function Sources({ list }) {
  if (!list?.length) return null
  return <Fold title={`Sources (${list.length})`}>{list.map((u) => <LinkText key={u} url={u} />)}</Fold>
}

export function Mark({ size = 28, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30">
      <Rect x="1" y="1" width="28" height="28" rx="7" fill="none" stroke={color} strokeWidth="1.6" />
      <Path d="M6 22 C 11 22, 11 14, 15 14 S 19 8, 24 8" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <Circle cx="6" cy="22" r="2.2" fill={color} /><Circle cx="15" cy="14" r="2.2" fill={color} /><Circle cx="24" cy="8" r="2.2" fill={color} />
    </Svg>
  )
}

const type = StyleSheet.create({
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 34 },
  h2: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  h3: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: font.body, fontSize: 16, lineHeight: 24 },
  muted: { fontFamily: font.body, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: font.body, fontSize: 14, lineHeight: 21 },
  label: { fontFamily: font.bold, fontSize: 15, lineHeight: 22 },
  eyebrow: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  btn: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  chip: { fontFamily: font.medium, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  pill: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
})
const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 10 },
  btn: { minHeight: 48, borderRadius: 10, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 11, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 9, justifyContent: 'center', maxWidth: '100%' },
  chipStatic: { minHeight: 0, paddingVertical: 5 },
  pill: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 9, paddingVertical: 3 },
  notice: { borderRadius: 12, padding: 14, gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  check: { flexDirection: 'row', gap: 12, paddingVertical: 10, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  fold: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 52 },
  link: { textDecorationLine: 'underline', paddingVertical: 4 },
})
