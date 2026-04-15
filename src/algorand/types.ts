import type { SuggestedParams } from 'algosdk'

export interface AlgorandPendingTransaction {
  confirmedRound: number
  sender: string
  note: string | null
  poolError: string
}

export interface AlgorandClient {
  getSuggestedParams(): Promise<SuggestedParams>
  sendRawTransaction(signedTransaction: Uint8Array): Promise<string>
  waitForConfirmation(txId: string, waitRounds: number): Promise<void>
  getPendingTransaction(txId: string): Promise<AlgorandPendingTransaction | null>
}
