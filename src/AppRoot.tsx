import { App } from './App'
import { peraWalletClient } from './wallet/peraClient'

export function AppRoot() {
  return <App walletClient={peraWalletClient} />
}
