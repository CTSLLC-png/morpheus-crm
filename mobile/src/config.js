import { Platform } from 'react-native'

export const SITE = 'https://legacy.morpheuscr.com'
export const SUPPORT_EMAIL = 'tyrone.pettway@ctsllc.group'

// Public by design: the browser key the website also ships. Row Level Security
// in the database decides what each signed-in person can read.
export const SUPABASE_URL = 'https://ymavrmekxiwdphdyteau.supabase.co'
export const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InltYXZybWVreGl3ZHBoZHl0ZWF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4Mjg0MDIsImV4cCI6MjA5ODQwNDQwMn0.EdXN9Bw90VuhFTmTnCK11woGBX1dS30H_jewetwuWi0'

// Buying inside the app. Off on both platforms: the app then only opens guides
// already bought on the website, and shows no price or buy link.
//
// Before turning ios on: live Stripe keys must be set on create-checkout, and
// the app must be offered in the US App Store only (Apple allows web checkout
// links there, guideline 3.1.1(a)).
// Before turning android on: enroll in Google Play's external content links
// program and add its API; Google does not allow a plain link without it.
const CHECKOUT = { ios: false, android: false }
export const CAN_BUY = CHECKOUT[Platform.OS] === true
