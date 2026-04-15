import type { Transaction } from 'algosdk'

export type WalletDisconnectHandler = () => void
export type WalletUnsubscribe = () => void

export interface WalletSignerTransaction {
  txn: Transaction
  authAddr?: string
  signers?: string[]
  message?: string
}

export interface WalletClient {
  readonly isConnected: boolean
  connect(): Promise<string[]>
  reconnectSession(): Promise<string[]>
  disconnect(): Promise<void | undefined>
  onDisconnect(handler: WalletDisconnectHandler): WalletUnsubscribe
  signTransaction(txGroups: WalletSignerTransaction[][], signerAddress?: string): Promise<Uint8Array[]>
}
