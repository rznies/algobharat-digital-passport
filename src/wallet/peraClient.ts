import { PeraWalletConnect } from '@perawallet/connect'
import type {
  WalletClient,
  WalletDisconnectHandler,
  WalletSignerTransaction,
  WalletUnsubscribe
} from './types'

const TESTNET_CHAIN_ID = 416002

class PeraWalletClient implements WalletClient {
  private readonly connector = new PeraWalletConnect({
    chainId: TESTNET_CHAIN_ID
  })

  get isConnected(): boolean {
    return this.connector.isConnected
  }

  async connect(): Promise<string[]> {
    return this.connector.connect()
  }

  async reconnectSession(): Promise<string[]> {
    return this.connector.reconnectSession()
  }

  async disconnect(): Promise<void | undefined> {
    return this.connector.disconnect()
  }

  async signTransaction(
    txGroups: WalletSignerTransaction[][],
    signerAddress?: string
  ): Promise<Uint8Array[]> {
    return this.connector.signTransaction(txGroups, signerAddress)
  }

  onDisconnect(handler: WalletDisconnectHandler): WalletUnsubscribe {
    this.connector.connector?.on('disconnect', handler)
    return () => {
      this.connector.connector?.off('disconnect')
    }
  }
}

export const peraWalletClient = new PeraWalletClient()
