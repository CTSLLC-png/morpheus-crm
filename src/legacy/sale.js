// src/legacy/sale.js
// ── Legacy Path — limited-time sale pricing for the app (display only) ──
// The price actually charged is decided server-side in
// supabase/functions/create-checkout (SALES). This file only changes what the
// app shows. Keep the windows in step with that function and with
// public/legacy/sale.js (the static landing page copy).

// The everyday price ($5 since Dec 9, 2026). Keep in step with
// LIST_PRICE_CENTS in supabase/functions/create-checkout.
export const LIST_PRICE_CENTS = 500

// No sale is scheduled. (Cyber Monday, Nov 30, 2026, has ended.)
export const LP_SALES = []

export function activeSale(now = Date.now()) {
  return LP_SALES.find((s) => now >= Date.parse(s.startsAt) && now < Date.parse(s.endsAt)) || null
}

export const dollars = (cents) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`

/** Price shown in unlock cards: "$5", or the sale price with the list price struck through. */
export function priceHtml() {
  const sale = activeSale()
  if (!sale) return `${dollars(LIST_PRICE_CENTS)}<small>one time, plus sales tax where applicable</small>`
  return `${dollars(sale.amountCents)} <s style="font-size:.5em;opacity:.7">${dollars(LIST_PRICE_CENTS)}</s>` +
    `<small>${sale.label} price, today only (${sale.code}). One time, plus sales tax where applicable</small>`
}

/** Short plain-text price, e.g. "$3 (Spring Sale, today only)" or "$5". */
export function priceText() {
  const sale = activeSale()
  return sale ? `${dollars(sale.amountCents)} (${sale.label}, today only)` : dollars(LIST_PRICE_CENTS)
}
