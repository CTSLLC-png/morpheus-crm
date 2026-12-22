import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { CATS, KIND, LABELS, SKIP, bandFor, people } from '../engine'
import { font } from '../theme'
import { Bullets, Btn, Card, Checklist, Chip, Chips, Fact, Fold, LinkText, Notice, Page, Pill, Section, Sources, T } from '../ui'
import { AskButton, Unlock } from './shared'

export const GUIDES = {
  stages: ['Life stages', 'What to focus on at every age, cradle to grave'],
  library: ['Options library', 'Every place a family’s money can go'],
  estate: ['Trusts and estate', 'Who gets what, and who’s in charge'],
  insurance: ['Insurance and financing', 'Protect the family, then put policies to work'],
  burial: ['Burial and legacy', 'Funeral traditions, costs and family plots'],
}
const words = (x) => { const t = String(x).replace(/-/g, ' ').replace(/([A-Z])/g, ' $1').toLowerCase(); return t[0].toUpperCase() + t.slice(1) }

export function Learn({ app }) {
  return (
    <Page title="Guides" intro={app.access ? 'Saved on this phone, so you can read them offline.' : 'Your screener and plan are free. The full guides come with lifetime access.'}>
      <Card style={{ padding: 0, gap: 0 }}>
        {Object.entries(GUIDES).map(([k, [name, desc]], i) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => app.go(k)} style={({ pressed }) => [s.row, i ? { borderTopWidth: 1 } : null, { borderColor: app.colors.line, opacity: pressed ? 0.6 : 1 }]}>
            <View style={{ flex: 1, gap: 2 }}><T v="h3">{name}</T><T v="small" color={app.colors.muted}>{desc}</T></View>
            {app.content ? <T color={app.colors.muted}>›</T> : <T accessibilityLabel="Locked">🔒</T>}
          </Pressable>
        ))}
      </Card>
      {app.access ? null : <Unlock app={app} />}
    </Page>
  )
}

export function Locked({ app, name }) {
  const pending = app.access && !app.content
  return (
    <Page title={GUIDES[name][0]} intro={GUIDES[name][1]}>
      {pending ? <Notice><T v="small">Your access is active, but the guides didn&apos;t load. Check your connection and try again.</T><Btn label="Try again" onPress={app.refresh} busy={app.loading} /></Notice> : <Unlock app={app} />}
    </Page>
  )
}

const Opts = ({ app, ids }) => <Chips>{ids.filter((i) => app.index[i]).map((i) => <Chip key={i} label={app.index[i].name} onPress={() => app.go('detail', { id: i })} />)}</Chips>

function Item({ app, id, eyebrow, body, extra, cta = 'Details', pill }) {
  const x = app.index[id]
  return (
    <Card>
      {pill}
      {eyebrow ? <T v="eyebrow">{eyebrow}</T> : null}
      <T v="h3">{x.name}</T>
      <T>{body}</T>
      {extra}
      <Btn label={cta} onPress={() => app.go('detail', { id })} style={{ alignSelf: 'flex-start' }} />
    </Card>
  )
}

// The database does not keep field order, so put the explanation first.
const ORDER = ['whatItIs', 'description', 'howItWorks', 'whyItMatters', ...Object.keys(LABELS)]
const rank = (k) => (ORDER.includes(k) ? ORDER.indexOf(k) : ORDER.length)

export function Detail({ app, params }) {
  const x = app.index[params.id]
  const value = (v) => Array.isArray(v) ? <Bullets items={v} />
    : v && typeof v === 'object' ? <View style={{ gap: 6 }}>{Object.entries(v).map(([k, y]) => <T key={k}>{`${words(k)}: ${y}`}</T>)}</View> : String(v)
  return (
    <Page eyebrow={[KIND[params.id.split(':')[0]], x.category && words(x.category)].filter(Boolean).join(' · ')} title={x.name}>
      {Object.entries(x).filter(([k, v]) => !SKIP.includes(k) && v != null && v !== '').sort((a, b) => rank(a[0]) - rank(b[0])).map(([k, v]) => <Fact key={k} label={LABELS[k] || words(k)}>{value(v)}</Fact>)}
      <AskButton app={app} topic={`${x.name}: ${x.whatItIs || x.howItWorks || x.description || ''}`} />
      {x.sourceUrl ? <Fact label="Source"><LinkText url={x.sourceUrl} /></Fact> : null}
      <T v="small" color={app.colors.muted}>Education only. Confirm details with a licensed professional in your state.</T>
    </Page>
  )
}

export function Stages({ app }) {
  const [cur, setCur] = useState(() => bandFor(+app.intakeOrSample.age || 30).id)
  const bands = app.content.ageBands
  const b = bands.find((x) => x.id === cur) || bands[0]
  const who = people(app.intakeOrSample).filter((p) => p.age >= b.ages[0] && p.age <= b.ages[1]).map((p) => p.role)
  const fits = <Card><T v="h3">Options that fit this stage</T><Opts app={app} ids={b.vehicleIds.map((i) => `v:${i}`)} /></Card>
  return (
    <Page title="What to focus on at every age">
      <Chips>{bands.map((x) => <Chip key={x.id} role="tab" on={x.id === b.id} label={x.label.replace(/^The /, '').replace(/ Years$/, '')} onPress={() => setCur(x.id)} />)}</Chips>
      <View style={{ gap: 6 }}>
        <T v="eyebrow">{`Ages ${b.ages[0]}${b.ages[1] >= 120 ? ' and up' : ` to ${b.ages[1]}`}${who.length ? ` · ${who.join(', ')}` : ''}`}</T>
        <T v="h2">{`${b.label}: ${b.headline}`}</T>
        <T>{b.whyItMatters}</T>
      </View>
      <Chips>{b.priorities.map((p) => <Chip key={p} label={p} />)}</Chips>
      {b.lessons.map((l, i) => (
        <Fold key={`${b.id}${i}`} title={l.title} open={i === 0}>
          <T>{l.body}</T><AskButton app={app} topic={`${l.title} (for ${b.label}, ages ${b.ages[0]} to ${b.ages[1]})`} />
        </Fold>
      ))}
      <Card><T v="h3">Checklist for this stage</T><Checklist id={b.id} items={b.checklist} checks={app.checks} onToggle={app.toggleCheck} /></Card>
      {b.parentActions.length ? <Card><T v="h3">What parents and guardians do</T><Checklist id={`${b.id}.parent`} items={b.parentActions} checks={app.checks} onToggle={app.toggleCheck} /></Card> : null}
      {fits}
    </Page>
  )
}

export function Library({ app }) {
  const c = app.colors
  const [cat, setCat] = useState('all')
  const [mine, setMine] = useState(false)
  const [q, setQ] = useState('')
  const ages = people(app.intakeOrSample).map((p) => p.age)
  const all = app.content.vehicles
  const list = all.filter((v) => (cat === 'all' || v.category === cat) &&
    (!mine || ages.some((a) => (v.minAge == null || a >= v.minAge) && (v.maxAge == null || a <= v.maxAge))) &&
    (!q || `${v.name} ${v.whatItIs}`.toLowerCase().includes(q.trim().toLowerCase())))
  return (
    <Page title="Options library" intro={`${all.length} options, from a child's first account to Social Security. Open any one for the 2026 rules, taxes, risks and a first step.`}>
      <TextInput accessibilityLabel="Search options" placeholder="Search options" placeholderTextColor={c.muted} value={q} onChangeText={setQ} clearButtonMode="while-editing" returnKeyType="search"
        style={[s.search, { borderColor: c.muted, backgroundColor: c.surface, color: c.ink }]} />
      <Chips>
        <Chip role="checkbox" on={mine} label="Fits my household's ages" onPress={() => setMine(!mine)} />
        {CATS.map(([k, l]) => <Chip key={k} role="tab" on={cat === k} label={l} onPress={() => setCat(k)} />)}
      </Chips>
      {list.length ? list.map((v) => (
        <Item key={v.id} app={app} id={`v:${v.id}`} body={v.whatItIs}
          eyebrow={`${words(v.category)}${v.minAge != null || v.maxAge != null ? ` · ages ${v.minAge ?? 0}${v.maxAge != null ? ` to ${v.maxAge}` : ' and up'}` : ''}`} />
      )) : <T v="muted">No options match. Clear the search or pick another category.</T>}
    </Page>
  )
}

const FACTS = { federalEstateTaxExemption: 'Federal estate tax exemption', annualGiftExclusion: 'Annual gift exclusion', giftToNonCitizenSpouse: 'Gifts to a non-citizen spouse', stateEstateTaxes: 'State estate taxes', stateInheritanceTaxes: 'State inheritance taxes', medicaidLookBack: 'Medicaid look-back' }

export function Estate({ app }) {
  const E = app.content.trusts
  const d = app.isSample ? {} : app.intake
  const status = { will: d.hasWill, 'durable-power-of-attorney': d.hasPOA, 'health-care-proxy': d.hasHealthcareProxy, 'beneficiary-designations': d.beneficiariesUpdated }
  const pill = (v) => v === 'yes' ? <Pill label="In place" tone="good" /> : v === 'no' ? <Pill label="Missing" tone="crit" /> : v ? <Pill label="Check" tone="warn" /> : null
  return (
    <Page title="Deciding who gets what, and who's in charge" intro={E.intro}>
      <Section title="Documents every adult needs">
        {E.basics.map((b) => <Item key={b.id} app={app} id={`b:${b.id}`} body={b.whatItIs} pill={pill(status[b.id])} cta="Why it matters" />)}
      </Section>
      <Section title="Family trusts, explained" sub="A trust is a legal container that holds assets for the people you name, with rules you set.">
        {E.trusts.map((t) => <Item key={t.id} app={app} id={`t:${t.id}`} body={t.whatItIs} cta="Pros, cons and an example" extra={<><Fact label="Who it's for">{t.whoItsFor}</Fact><Fact label="Typical cost">{t.typicalCost}</Fact></>} />)}
      </Section>
      <Section title="2026 numbers to know">
        <Card style={{ gap: 14 }}>{Object.entries(FACTS).map(([k, l]) => <Fact key={k} label={l}>{E.keyFacts2026[k]}</Fact>)}</Card>
        {E.keyFacts2026.note ? <T v="small">{E.keyFacts2026.note}</T> : null}
      </Section>
      <Section title="Questions for an estate attorney"><Card><Bullets items={E.questionsToAskAnEstateAttorney} /></Card></Section>
      <Sources list={E.sources} />
    </Page>
  )
}

const POLICY = { life: 'Life insurance', 'final-expense': 'Final expense', income: 'Income protection', health: 'Health', 'long-term-care': 'Long-term care', property: 'Property', liability: 'Liability' }

export function Insurance({ app }) {
  const [tab, setTab] = useState('types')
  const I = app.content.insurance, L = app.content.leverage
  return (
    <Page title="Protect the family, then put the policies to work" intro="Insurance comes first because it protects everything else. Some policies can also be pledged or borrowed against.">
      <Chips><Chip role="tab" on={tab === 'types'} label="Types of insurance" onPress={() => setTab('types')} /><Chip role="tab" on={tab === 'fin'} label="Using policies for financing" onPress={() => setTab('fin')} /></Chips>
      {tab === 'types' ? (
        <>
          <T>{I.intro}</T>
          <Fold title="Insurance words, defined">{Object.entries(I.keyTerms).map(([k, v]) => <Fact key={k} label={words(k)}>{v}</Fact>)}</Fold>
          {[...new Set(I.policies.map((p) => p.category))].map((k) => (
            <Section key={k} title={POLICY[k] || words(k)}>
              {I.policies.filter((p) => p.category === k).map((p) => <Item key={p.id} app={app} id={`i:${p.id}`} body={p.whatItIs} cta="Pros, cons and watch-outs" extra={<Fact label="Cost">{p.costNote}</Fact>} />)}
            </Section>
          ))}
          <Section title="Questions for a licensed agent"><Card><Bullets items={I.questionsToAskALicensedAgent} /></Card></Section>
          <Sources list={I.sources} />
        </>
      ) : (
        <>
          <T>{L.intro}</T>
          <Card><T v="h3">How cash value works</T><T>{L.howCashValueWorks}</T></Card>
          <Section title="Ways families use policies to reach financing">
            {L.strategies.map((x) => <Item key={x.id} app={app} id={`l:${x.id}`} body={x.howItWorks} cta="Steps, example and risks" extra={<Fact label="Who should avoid it">{x.whoShouldAvoid}</Fact>} />)}
          </Section>
          <Section title={L.comparison.title}>
            <Card><T v="h3">Buy term, invest the difference</T><T>{L.comparison.buyTermInvestDifference}</T></Card>
            <Card><T v="h3">Permanent policy with cash value</T><T>{L.comparison.permanentPolicyApproach}</T></Card>
            <Notice><T v="label">Bottom line</T><T>{L.comparison.bottomLine}</T></Notice>
          </Section>
          <Sources list={L.sources} />
        </>
      )}
    </Page>
  )
}

export function Burial({ app }) {
  const F = app.content.funeral
  const [cur, setCur] = useState(() => (F.traditions.some((t) => t.id === app.intakeOrSample.faithTradition) ? app.intakeOrSample.faithTradition : null))
  const t = F.traditions.find((x) => x.id === cur)
  return (
    <Page title="Planning a goodbye, before anyone has to" intro={F.intro}>
      <Fold title="When a loved one dies: a checklist"><Checklist id="after" items={F.afterDeathChecklist} checks={app.checks} onToggle={app.toggleCheck} /></Fold>
      <Card><T v="h3">Why families plan ahead</T><Bullets items={F.whyPlanAhead} /></Card>
      <Section title="Traditions and customs" sub="Choose a tradition to see its customs.">
        <Chips>{F.traditions.map((x) => <Chip key={x.id} role="tab" on={x.id === cur} label={x.tradition} onPress={() => setCur(x.id)} />)}</Chips>
        {t ? (
          <Card style={{ gap: 14 }}>
            <View><T v="eyebrow">{t.faith}</T><T v="h2">{t.tradition}</T></View>
            <T>{t.overview}</T>
            <Fact label="Timing">{t.timing}</Fact><Fact label="Caring for the body">{t.bodyCare}</Fact><Fact label="The service">{t.service}</Fact>
            <Fact label="Burial or cremation">{t.finalDisposition}</Fact><Fact label="Mourning">{t.mourning}</Fact><Fact label="Cemetery and plots">{t.cemetery}</Fact>
            <Fact label="Costs">{t.costNotes}</Fact><Fact label="For guests">{t.respectNotes}</Fact>
            <Fact label="Questions for clergy or the funeral home"><Bullets items={t.questionsForClergyOrFuneralHome} /></Fact>
            <T v="small" color={app.colors.muted}>Practices vary by congregation, family and region. Your clergy or community&apos;s funeral home is the final word.</T>
          </Card>
        ) : null}
      </Section>
      <Section title="Step by step">{F.planningSteps.map((x, i) => <Fold key={x.title} title={x.title} open={i === 0}><T>{x.body}</T></Fold>)}</Section>
      <Section title="Cemetery lots and family plots" sub={F.cemeteryLots.intro}>
        {F.cemeteryLots.options.map((o) => <Fold key={o.name} title={o.name}><T>{o.description}</T><Fact label="Typical cost">{o.typicalCost}</Fact><Fact label="Tips">{o.tips}</Fact></Fold>)}
        <Card><T v="h3">Buying for the whole family</T><Bullets items={F.cemeteryLots.familyPlotTips} /></Card>
        <Card><T v="h3">Questions to ask the cemetery</T><Bullets items={F.cemeteryLots.questionsToAsk} /></Card>
        <T v="small">{F.cemeteryLots.stateNote}</T>
      </Section>
      <Section title="What it costs"><Card style={{ gap: 14 }}>{F.costs.map((x) => <View key={x.item} style={{ gap: 2 }}><T v="label">{x.item}</T><T>{x.typicalRange}</T><T v="small" color={app.colors.muted}>{x.note}</T></View>)}</Card></Section>
      <Section title="Ways to pay">{F.paymentOptions.map((p) => <Item key={p.id} app={app} id={`f:${p.id}`} body={p.description} cta="Pros and cons" />)}</Section>
      <Section title="Your rights under the FTC Funeral Rule"><Card><Bullets items={F.consumerRights} /></Card></Section>
      <Section title="Veterans"><Card><T>{F.veterans.summary}</T><Bullets items={F.veterans.benefits} /><Fact label="How to apply">{F.veterans.howToApply}</Fact></Card></Section>
      <Sources list={F.sources} />
    </Page>
  )
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 64 },
  search: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, fontFamily: font.body, fontSize: 16 },
})
