import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'

// Sign-in tokens and screener answers go in the phone's keychain/keystore.
// It rejects large values on some devices, so long ones are split into parts.
const PART = 1800
const web = Platform.OS === 'web'
const clean = (k) => k.replace(/[^\w.-]/g, '_')

async function removeSecure(key) {
  const k = clean(key)
  const n = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0
  await SecureStore.deleteItemAsync(`${k}.n`)
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`)
}

export const secure = web ? AsyncStorage : {
  async getItem(key) {
    const k = clean(key)
    const n = Number(await SecureStore.getItemAsync(`${k}.n`))
    if (!n) return null
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`)))
    return parts.some((p) => p == null) ? null : decodeURIComponent(parts.join(''))
  },
  async setItem(key, value) {
    await removeSecure(key)
    const k = clean(key)
    const text = encodeURIComponent(value) // ASCII only, so PART is also a byte count
    const n = Math.max(1, Math.ceil(text.length / PART))
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, text.slice(i * PART, (i + 1) * PART))
    await SecureStore.setItemAsync(`${k}.n`, String(n))
  },
  removeItem: removeSecure,
}

async function readJson(store, key) {
  try { return JSON.parse(await store.getItem(key)) } catch { return null }
}

const INTAKE = 'lp.intake'
const GUIDES = 'lp.guides'
const CHECKS = 'lp.checks'
const GUIDES_MAX_AGE = 14 * 24 * 60 * 60 * 1000

// Screener answers: { uid: string | null, answers }. uid is null for a guest.
export const readIntake = () => readJson(secure, INTAKE)
export const writeIntake = (uid, answers) => secure.setItem(INTAKE, JSON.stringify({ uid, answers }))

/** Guides saved for offline reading. Good for 14 days, for the same account only. */
export async function readGuides(uid) {
  const g = await readJson(AsyncStorage, GUIDES)
  return g && g.uid === uid && Date.now() - g.at < GUIDES_MAX_AGE ? g.content : null
}
export const writeGuides = (uid, content) => AsyncStorage.setItem(GUIDES, JSON.stringify({ uid, at: Date.now(), content }))
export const clearGuides = () => AsyncStorage.removeItem(GUIDES)

// Checklist ticks live on this phone only.
export const readChecks = async () => (await readJson(AsyncStorage, CHECKS)) || {}
export const writeChecks = (c) => AsyncStorage.setItem(CHECKS, JSON.stringify(c))

export async function clearAll() {
  await Promise.allSettled([secure.removeItem(INTAKE), clearGuides(), AsyncStorage.removeItem(CHECKS)])
}
