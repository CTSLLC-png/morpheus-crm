import { GOALS, kidsOf } from './engine'

function profileLine(d) {
  const kids = kidsOf(d)
  const parts = [`I'm ${d.age}`, `living in ${d.state}`]
  if (['married', 'partnered'].includes(d.maritalStatus)) parts.push(d.maritalStatus)
  if (kids.length) parts.push(`with children aged ${kids.join(', ')}`)
  const goals = (d.goals || []).map((g) => (GOALS.find((x) => x[0] === g) || [g, g])[1].toLowerCase())
  if (goals.length) parts.push(`and my goals are: ${goals.join(', ')}`)
  return `${parts.join(', ')}.`
}

/** Link that opens the question in Claude. Pass a profile only when the person chose to share it. */
export function askUrl(topic, profile) {
  const q = "I'm using Legacy Path, a financial education app about building generational wealth. " +
    (profile ? `${profileLine(profile)} ` : '') +
    `Please explain in plain language: ${topic} Cover how it works, the pros and cons, common mistakes, ` +
    "and the questions I should ask a licensed professional. This is for education; don't tell me what to buy."
  return `https://claude.ai/new?q=${encodeURIComponent(q)}`
}
