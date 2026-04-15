import type { SuggestedParams } from 'algosdk'

export interface AlgorandClient {
  getSuggestedParams(): Promise<SuggestedParams>
  sendRawTransaction(signedTransaction: Uint8Array): Promise<string>
  waitForConfirmation(txId: string, waitRounds: number): Promise<void>
}
