// Shared bits for the EmpowerCare screen.
const font = "'DM Sans',sans-serif"
export const btn = { padding: '6px 12px', border: '1px solid #CBD8E6', borderRadius: '8px', background: '#fff', color: '#0D1B2A', fontSize: '12px', fontWeight: 500, cursor: 'pointer', fontFamily: font }
export const btnDark = { ...btn, background: '#0D1B2A', borderColor: '#0D1B2A', color: '#fff' }
export const field = { padding: '6px 9px', border: '1px solid #CBD8E6', borderRadius: '8px', background: '#fff', color: '#0D1B2A', fontSize: '12.5px', fontFamily: font, boxSizing: 'border-box' }

/** Date-only strings are read as local dates, so they never show a day early. */
export function when(d) {
  if (!d) return '—'
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d).toLocaleDateString()
}
