import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import * as WebBrowser from 'expo-web-browser'
import Svg, { Path } from 'react-native-svg'
import { useFonts } from 'expo-font'
import { PublicSans_400Regular } from '@expo-google-fonts/public-sans/400Regular'
import { PublicSans_500Medium } from '@expo-google-fonts/public-sans/500Medium'
import { PublicSans_700Bold } from '@expo-google-fonts/public-sans/700Bold'
import { Spectral_600SemiBold } from '@expo-google-fonts/spectral/600SemiBold'

import { checkoutUrl, hasAccess, loadContent, loadIntake, saveIntake, supabase } from './src/api'
import * as store from './src/storage'
import { SAMPLE } from './src/engine'
import { font, useTheme } from './src/theme'
import { Mark, Notice, T } from './src/ui'
import Plan from './src/screens/Plan'
import Screener from './src/screens/Screener'
import Ask from './src/screens/Ask'
import { Account, Auth } from './src/screens/Account'
import { Burial, Detail, Estate, GUIDES, Insurance, Learn, Library, Locked, Stages } from './src/screens/Guides'

SplashScreen.preventAutoHideAsync().catch(() => {})

const TABS = [
  ['plan', 'Plan', 'M4 19 C 9 19, 9 12, 12 12 S 15 5, 20 5 M4 19 h.01 M12 12 h.01 M20 5 h.01'],
  ['learn', 'Guides', 'M12 6 C 9 4, 6 4, 3.5 5 V 18.5 C 6 17.5, 9 17.5, 12 19.5 C 15 17.5, 18 17.5, 20.5 18.5 V 5 C 18 4, 15 4, 12 6 V 19.5'],
  ['ask', 'Ask AI', 'M4 5 H 20 V 16 H 11 L 7 20 V 16 H 4 Z'],
  ['account', 'Account', 'M12 12 A 4 4 0 1 0 12 4 A 4 4 0 0 0 12 12 M4.5 20 C 5 16, 8 14.5, 12 14.5 S 19 16, 19.5 20'],
]
const SCREENS = {
  plan: Plan, learn: Learn, ask: Ask, account: Account, screener: Screener, auth: Auth,
  stages: Stages, library: Library, estate: Estate, insurance: Insurance, burial: Burial, detail: Detail,
}

function buildIndex(C) {
  if (!C) return null
  const out = {}
  const put = (k, list) => list.forEach((x) => { out[`${k}:${x.id}`] = x })
  put('v', C.vehicles); put('i', C.insurance.policies); put('t', C.trusts.trusts)
  put('b', C.trusts.basics); put('l', C.leverage.strategies); put('f', C.funeral.paymentOptions)
  return out
}

function Shell() {
  const colors = useTheme()
  const [tab, setTab] = useState('plan')
  const [stack, setStack] = useState([])
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState(null)
  const [intake, setIntake] = useState(null)
  const [data, setData] = useState({ access: false, content: null })
  const [checks, setChecks] = useState({})
  const [loading, setLoading] = useState(false)
  const [buying, setBuying] = useState(false)
  const [banner, setBanner] = useState(null)
  const uid = session?.user?.id || null
  const uidRef = useRef(null)
  uidRef.current = uid

  const go = useCallback((name, params) => setStack((s) => [...s, { name, params, key: `${name}${s.length}${params?.id || ''}` }]), [])
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), [])

  // Saved answers show straight away; the network catches up afterwards.
  useEffect(() => {
    let sub
    ;(async () => {
      const [saved, ticks, auth] = await Promise.all([store.readIntake(), store.readChecks(), supabase.auth.getSession().catch(() => null)])
      const s = auth?.data?.session || null
      if (saved?.answers && (saved.uid === null || saved.uid === s?.user?.id)) setIntake(saved.answers)
      setChecks(ticks)
      setSession(s)
      setReady(true)
      sub = supabase.auth.onAuthStateChange((_e, next) => setSession(next)).data.subscription
    })()
    return () => sub?.unsubscribe()
  }, [])

  const refresh = useCallback(async (quiet) => {
    const id = uidRef.current
    if (!id) return
    setLoading(true)
    try {
      const access = await hasAccess(id)
      const content = access ? await loadContent() : null
      if (content) await store.writeGuides(id, content).catch(() => {})
      if (!access) await store.clearGuides()
      const [remote, local] = [await loadIntake(id), await store.readIntake()]
      if (uidRef.current !== id) return
      setData({ access, content })
      if (remote) { setIntake(remote); await store.writeIntake(id, remote) }
      else if (local?.answers && (local.uid === null || local.uid === id)) {
        // First sign-in after using the screener as a guest: keep those answers.
        setIntake(local.answers)
        await store.writeIntake(id, local.answers)
        await saveIntake(id, local.answers)
      } else setIntake(null)
      if (quiet !== true) setBanner(access ? 'Lifetime access is active.' : "We didn't find a purchase on this account.")
    } catch {
      if (uidRef.current !== id) return
      const content = await store.readGuides(id)
      if (content) setData({ access: true, content })
      setBanner(content ? "You're offline. Showing the guides saved on this phone." : "We couldn't reach Legacy Path. Check your connection and try again.")
    } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    if (!ready) return
    if (uid) { setStack((s) => s.filter((x) => x.name !== 'auth')); refresh(true) } else setData({ access: false, content: null })
  }, [uid, ready, refresh])

  // Coming back from checkout in the browser: look for the purchase.
  useEffect(() => {
    if (!buying) return undefined
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { setBuying(false); refresh() } })
    return () => sub.remove()
  }, [buying, refresh])

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { back(); return true }
      if (tab !== 'plan') { setTab('plan'); return true }
      return false
    })
    return () => sub.remove()
  }, [stack.length, tab, back])

  const index = useMemo(() => buildIndex(data.content), [data.content])
  const app = {
    colors, go, back, refresh, session, intake, checks, loading, buying, index, ...data,
    isSample: !intake, intakeOrSample: intake || SAMPLE,
    toggleCheck: (k) => setChecks((c) => { const n = { ...c, [k]: !c[k] }; store.writeChecks(n).catch(() => {}); return n }),
    finishScreener: async (d) => {
      setIntake(d); setStack([]); setTab('plan'); setBanner(null)
      try {
        await store.writeIntake(uid, d)
        if (uid) await saveIntake(uid, d)
      } catch { setBanner('Your plan is ready, but your answers were not saved to your account. Update them again when you have a connection.') }
    },
    buy: async () => {
      if (!uid) { go('auth', { mode: 'signup' }); return }
      setBanner(null)
      try {
        const url = await checkoutUrl()
        if (url === 'owned') { refresh(); return }
        setBuying(true)
        await WebBrowser.openBrowserAsync(url)
        setBuying(false)
        refresh()
      } catch (e) { setBuying(false); setBanner(e.message) }
    },
    signOut: async (message) => {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      await store.clearAll()
      setSession(null); setIntake(null); setChecks({}); setData({ access: false, content: null }); setStack([]); setTab('account')
      setBanner(message || null)
    },
  }

  if (!ready) return <View style={{ flex: 1, backgroundColor: '#1C3D35' }} />
  const top = stack[stack.length - 1]
  const name = top?.name || tab
  const locked = (name in GUIDES || name === 'detail') && !data.content
  const Screen = locked ? Locked : SCREENS[name]

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.head }} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={[s.head, { backgroundColor: colors.head }]}>
        {top ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={back} style={s.back}>
            <Svg width={22} height={22} viewBox="0 0 22 22"><Path d="M14 4 L7 11 L14 18" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
        ) : <Mark color="#FFFFFF" />}
        <Text style={{ fontFamily: font.display, fontSize: 20, color: '#FFFFFF' }}>Legacy Path</Text>
      </View>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {banner ? (
          <View style={{ padding: 12, paddingBottom: 0 }}><Notice>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <T v="small" style={{ flex: 1 }}>{banner}</T>
              <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setBanner(null)}><T v="label">Dismiss</T></Pressable>
            </View>
          </Notice></View>
        ) : null}
        <Screen key={top?.key || tab} app={app} params={top?.params} name={name === 'detail' ? 'library' : name} />
      </View>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.surface }}>
        <View accessibilityRole="tablist" style={[s.tabs, { borderColor: colors.line }]}>
          {TABS.map(([k, label, d]) => {
            const col = tab === k ? colors.brand : colors.muted
            return (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => { setTab(k); setStack([]) }} style={s.tab}>
                <Svg width={24} height={24} viewBox="0 0 24 24"><Path d={d} stroke={col} strokeWidth={tab === k ? 2.4 : 1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
                <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: tab === k ? font.bold : font.medium, fontSize: 12, color: col }}>{label}</Text>
              </Pressable>
            )
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  )
}

export default function App() {
  const [loaded, error] = useFonts({ PublicSans_400Regular, PublicSans_500Medium, PublicSans_700Bold, Spectral_600SemiBold })
  const show = loaded || !!error
  useEffect(() => { if (show) SplashScreen.hideAsync().catch(() => {}) }, [show])
  if (!show) return null
  return <SafeAreaProvider><Shell /></SafeAreaProvider>
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 52 },
  back: { width: 32, height: 44, justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderTopWidth: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8, minHeight: 56 },
})
