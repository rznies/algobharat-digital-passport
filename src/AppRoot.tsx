import { App } from './App'
import { algorandClient } from './algorand/client'
import { peraWalletClient } from './wallet/peraClient'

export function AppRoot() {
  return <App walletClient={peraWalletClient} algorandClient={algorandClient} />
}
