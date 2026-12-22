import { View } from 'react-native'
import { CAN_BUY } from '../config'
import { askUrl } from '../ask'
import { Bullets, Btn, Card, T, open } from '../ui'

export function AskButton({ app, topic, label = 'Ask AI about this' }) {
  // Quick links never include the family profile; only the Ask tab can, by choice.
  return <Btn label={`${label} ↗`} onPress={() => open(askUrl(topic))} style={{ alignSelf: 'flex-start' }} />
}

/** Shown wherever a guide needs lifetime access. */
export function Unlock({ app }) {
  return (
    <Card>
      <T v="h2">Included with lifetime access</T>
      <Bullets items={[
        '8 life stages, from the cradle years to the legacy years',
        '31 savings and investment options with 2026 rules',
        '10 trusts, 15 insurance types and 6 ways families use policies to reach financing',
        'Funeral and burial guides for 11 faith traditions, including family plots',
      ]} />
      {CAN_BUY ? (
        <View style={{ gap: 8 }}>
          <Btn kind="accent" label="Get lifetime access, $5" onPress={app.buy} busy={app.buying} />
          <T v="small">One time, plus sales tax where it applies. Checkout opens in your browser. 30-day refund policy.</T>
        </View>
      ) : null}
      {app.session ? <Btn label="Check my access" onPress={app.refresh} busy={app.loading} />
        : <Btn label="Already have access? Sign in" onPress={() => app.go('auth', { mode: 'signin' })} />}
    </Card>
  )
}
