export type WalletDisconnectHandler = () => void
export type WalletUnsubscribe = () => void

export interface WalletClient {
  readonly isConnected: boolean
  connect(): Promise<string[]>
  reconnectSession(): Promise<string[]>
  disconnect(): Promise<void | undefined>
  onDisconnect(handler: WalletDisconnectHandler): WalletUnsubscribe
}
