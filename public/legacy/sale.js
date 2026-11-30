// Legacy Path — limited-time sale display for the static landing page.
// Display only: the price charged is set server-side in
// supabase/functions/create-checkout. Keep LP_SALES in step with that function
// and with src/legacy/sale.js. Outside a sale window this script does nothing,
// so the page shows the regular $20 price.
(function () {
  var LP_SALES = [
    {
      code: 'CyberMonday',
      label: 'Cyber Monday',
      amountCents: 500,
      // Monday, Nov 30, 2026, 12:00 AM to 11:59:59 PM Eastern (UTC-5)
      startsAt: '2026-11-30T05:00:00Z',
      endsAt: '2026-12-01T05:00:00Z',
    },
  ]
  var now = Date.now()
  var sale = null
  for (var i = 0; i < LP_SALES.length; i++) {
    var s = LP_SALES[i]
    if (now >= Date.parse(s.startsAt) && now < Date.parse(s.endsAt)) { sale = s; break }
  }
  if (!sale) return
  var amt = '$' + (sale.amountCents / 100).toFixed(sale.amountCents % 100 ? 2 : 0)

  var banner = document.createElement('div')
  banner.setAttribute('role', 'note')
  banner.style.cssText = 'background:#111;color:#fff;text-align:center;padding:10px 16px;font-weight:600;font-size:.95rem'
  banner.innerHTML = sale.label + ' sale: lifetime access for <strong>' + amt + '</strong> <s style="opacity:.7">$20</s>, today only. ' +
    '<a href="signin?next=unlock" style="color:#fff;text-decoration:underline">Get it now</a>'
  document.body.insertBefore(banner, document.body.firstChild)

  var cta = document.querySelector('[data-lp-cta]')
  if (cta) cta.textContent = 'Get lifetime access · ' + amt + ' today'

  var price = document.querySelector('[data-lp-price]')
  if (price) {
    price.innerHTML = amt + ' <s style="font-size:.5em;color:var(--muted)">$20</s>' +
      '<small>' + sale.label + ' price, today only. One time, plus sales tax where applicable</small>'
  }
})()
