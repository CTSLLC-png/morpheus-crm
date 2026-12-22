import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg'
import { BANDS, SAMPLE, bandFor, people, recommend } from '../engine'
import { font, useTheme } from '../theme'
import { Btn, Card, Chip, Chips, Notice, Page, Pill, Rich, Section, T } from '../ui'
import { AskButton, Unlock } from './shared'

const PILLARS = {
  protect: ['Protect', 'Insurance that keeps setbacks from wiping you out'],
  foundation: ['Foundation', 'Savings, debt and credit'],
  grow: ['Grow', 'Retirement, investing, home, business, kids'],
  legacy: ['Legacy', 'Wills, trusts, beneficiaries, burial'],
}
const PRIORITY = { 1: ['Do first', 'crit'], 2: ['Work on next', 'warn'], 3: ['When ready', 'good'] }

/** Each person's age on a 0–100 line split into the eight life stages. */
function Lifeline({ d }) {
  const c = useTheme()
  const W = 340, x0 = 10, x1 = W - 10
  const X = (a) => x0 + (Math.min(a, 100) / 100) * (x1 - x0)
  const marks = []
  const lanes = []
  for (const p of people(d).sort((a, b) => a.age - b.age)) {
    const label = `${p.role}, ${p.age}`
    const half = label.length * 3.3 + 4
    const mid = Math.min(Math.max(X(p.age), half), W - half)
    let lane = 0
    while (lanes[lane] != null && lanes[lane] > mid - half) lane++
    lanes[lane] = mid + half
    marks.push({ ...p, label, mid, lane })
  }
  const top = lanes.length * 17 + 6
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Family lifeline. ${marks.map((m) => `${m.label}: ${bandFor(m.age).label}`).join('. ')}`}>
      <Svg width="100%" height={undefined} style={{ aspectRatio: W / (top + 44) }} viewBox={`0 0 ${W} ${top + 44}`}>
        {BANDS.map((b, i) => {
          const a = X(b.ages[0]), z = X(Math.min(b.ages[1] + 1, 100))
          return <Rect key={b.id} x={a} y={top} width={z - a} height={22} fill={i % 2 ? c.bandB : c.bandA} />
        })}
        {[0, 18, 35, 50, 65, 100].map((a) => <SvgText key={a} x={X(a)} y={top + 39} fontSize={12} fontFamily={font.body} fill={c.muted} textAnchor={a === 0 ? 'start' : a === 100 ? 'end' : 'middle'}>{a}</SvgText>)}
        {marks.map((m, i) => <Line key={`l${i}`} x1={X(m.age)} x2={X(m.age)} y1={top - 4 - m.lane * 17} y2={top + 11} stroke={m.role === 'You' ? c.accent : c.brand} strokeWidth={1.2} />)}
        {marks.map((m, i) => {
          const y = top - 7 - m.lane * 17
          const col = m.role === 'You' ? c.accent : c.brand
          return [
            <Circle key={`c${i}`} cx={X(m.age)} cy={top + 11} r={5} fill={col} />,
            <Rect key={`r${i}`} x={m.mid - m.label.length * 3.2} y={y - 11} width={m.label.length * 6.4} height={14} fill={c.surface} />,
            <SvgText key={`t${i}`} x={m.mid} y={y} fontSize={12} fontFamily={font.bold} fill={c.ink} textAnchor="middle">{m.label}</SvgText>,
          ]
        })}
      </Svg>
    </View>
  )
}

export default function Plan({ app }) {
  const { go, index, isSample } = app
  const d = app.intake || SAMPLE
  const items = useMemo(() => recommend(d), [d])
  const of = (p) => items.filter((r) => r.p === p)
  const [n1, n2] = [of(1).length, of(2).length]
  const stages = [...new Set(people(d).map((p) => bandFor(p.age).label))]

  const group = (p, title, sub) => of(p).length ? (
    <Section title={title} sub={sub}>
      {of(p).map((r) => (
        <Card key={r.id}>
          <Chips><Pill label={PRIORITY[p][0]} tone={PRIORITY[p][1]} /><Pill label={PILLARS[r.pillar][0]} /></Chips>
          <T v="h3">{r.title}</T>
          <Rich v="muted" text={`Why this shows up: ${r.why}`} />
          <T>{r.action}</T>
          {index && r.opts.some((o) => index[o]) ? (
            <View style={{ gap: 8 }}>
              <T v="label">Options to explore</T>
              <Chips>{r.opts.filter((o) => index[o]).map((o) => <Chip key={o} label={index[o].name} onPress={() => go('detail', { id: o })} />)}</Chips>
            </View>
          ) : r.opts.length && !index ? <T v="small">{`🔒 ${r.opts.length} option${r.opts.length === 1 ? '' : 's'} to explore with lifetime access`}</T> : null}
          <AskButton app={app} topic={`${r.title}. ${r.action}`} />
        </Card>
      ))}
    </Section>
  ) : null

  return (
    <Page eyebrow={`${isSample ? 'Example household' : 'Your family plan'} · ${d.state}`}
      title={n1 ? `${n1} thing${n1 > 1 ? 's' : ''} to do first, ${n2} to work on next` : `No urgent gaps. ${n2} thing${n2 === 1 ? '' : 's'} to strengthen`}
      intro={`${isSample ? 'This' : 'Your'} household spans ${stages.length} life stage${stages.length > 1 ? 's' : ''}: ${stages.join(', ')}.`}>
      {isSample ? (
        <Notice>
          <T v="small">You&apos;re looking at a made-up family: 34, married, renting in New York, two kids. Answer five short steps to see your own plan.</T>
          <Btn kind="primary" label="Take the free screener" onPress={() => go('screener')} />
        </Notice>
      ) : null}
      <Card><T v="label">Family lifeline, ages 0 to 100</T><Lifeline d={d} /></Card>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {Object.entries(PILLARS).map(([k, [name, desc]], i) => {
          const r = items.filter((x) => x.pillar === k)
          const [label, tone] = r.some((x) => x.p === 1) ? ['Needs attention', 'crit'] : r.some((x) => x.p === 2) ? ['In progress', 'warn'] : ['On track', 'good']
          return (
            <View key={k} style={[s.pillar, i ? { borderTopWidth: 1 } : null, { borderColor: app.colors.line }]}>
              <View style={{ flex: 1 }}><T v="label">{name}</T><T v="small" color={app.colors.muted}>{desc}</T></View>
              <Pill label={label} tone={tone} />
            </View>
          )
        })}
      </Card>
      {group(1, 'Do first', 'Gaps that could undo everything else')}
      {group(2, 'Work on next', 'The steps that build the base')}
      {group(3, "When you're ready", 'Growth and legacy moves')}
      {isSample ? null : <Btn label="Update my answers" onPress={() => go('screener')} />}
      {app.access ? null : <Unlock app={app} />}
      <T v="small" color={app.colors.muted}>These come from simple rules applied to {isSample ? 'the example answers' : 'your answers'}. They show topics people in similar situations commonly learn about, not recommendations to buy anything.</T>
    </Page>
  )
}

const s = StyleSheet.create({ pillar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 } })
