import { useColorScheme } from 'react-native'

const light = {
  bg: '#F3F5F1', surface: '#FFFFFF', surface2: '#E9EEE8', ink: '#17231F', muted: '#56655F', line: '#D5DDD6',
  brand: '#1C3D35', brandInk: '#FFFFFF', accent: '#8F5F18', accentInk: '#FFFFFF', accentSoft: '#F4E7CF',
  good: '#2C7A4B', goodSoft: '#E1F1E6', warn: '#8A540A', warnSoft: '#FBEBD3', crit: '#A8332F', critSoft: '#F8E1DF',
  head: '#1C3D35', bandA: '#DCE6DF', bandB: '#C9D8CE',
}
const dark = {
  bg: '#0E1513', surface: '#151F1C', surface2: '#1C2925', ink: '#E4EBE7', muted: '#9AAAA3', line: '#2A3833',
  brand: '#9CC7B6', brandInk: '#0E1513', accent: '#D9A95A', accentInk: '#0E1513', accentSoft: '#3A2E1A',
  good: '#72C295', goodSoft: '#18301F', warn: '#E3A857', warnSoft: '#35270F', crit: '#EE8A83', critSoft: '#3A1B19',
  head: '#17251F', bandA: '#1E2C27', bandB: '#27392F',
}
export const useTheme = () => (useColorScheme() === 'dark' ? dark : light)

export const font = {
  body: 'PublicSans_400Regular', medium: 'PublicSans_500Medium', bold: 'PublicSans_700Bold',
  display: 'Spectral_600SemiBold',
}
