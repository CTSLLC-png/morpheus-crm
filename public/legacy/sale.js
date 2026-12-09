// Legacy Path — list price ($5) and limited-time sale display for the static landing page.
// Display only: the price charged is set server-side in
// supabase/functions/create-checkout. Keep LP_SALES in step with that function
// and with src/legacy/sale.js. Outside a sale window this script does nothing,
// so the page shows the regular price written into the HTML. Keep LIST_PRICE_CENTS
// in step with create-checkout and src/legacy/sale.js.
(function () {
  var LIST_PRICE_CENTS = 500
  // No sale is scheduled. (Cyber Monday, Nov 30, 2026, has ended.)
  var LP_SALES = []
  var now = Date.now()
  var sale = null
  for (var i = 0; i < LP_SALES.length; i++) {
    var s = LP_SALES[i]
    if (now >= Date.parse(s.startsAt) && now < Date.parse(s.endsAt)) { sale = s; break }
  }
  if (!sale) return
  var fmt = function (c) { return '$' + (c / 100).toFixed(c % 100 ? 2 : 0) }
  var amt = fmt(sale.amountCents)
  var list = fmt(LIST_PRICE_CENTS)

  var banner = document.createElement('div')
  banner.setAttribute('role', 'note')
  banner.style.cssText = 'background:#111;color:#fff;text-align:center;padding:10px 16px;font-weight:600;font-size:.95rem'
  banner.innerHTML = sale.label + ' sale: lifetime access for <strong>' + amt + '</strong> <s style="opacity:.7">' + list + '</s>, today only. ' +
    '<a href="signin?next=unlock" style="color:#fff;text-decoration:underline">Get it now</a>'
  document.body.insertBefore(banner, document.body.firstChild)

  var cta = document.querySelector('[data-lp-cta]')
  if (cta) cta.textContent = 'Get lifetime access · ' + amt + ' today'

  var price = document.querySelector('[data-lp-price]')
  if (price) {
    price.innerHTML = amt + ' <s style="font-size:.5em;color:var(--muted)">' + list + '</s>' +
      '<small>' + sale.label + ' price, today only. One time, plus sales tax where applicable</small>'
  }
})()
