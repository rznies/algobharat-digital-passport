import algosdk from 'algosdk'
import type { AlgorandClient } from './types'

const TESTNET_ALGOD_SERVER = 'https://testnet-api.algonode.cloud'
const textDecoder = new globalThis.TextDecoder()

class AlgorandHttpClient implements AlgorandClient {
  private readonly algod = new algosdk.Algodv2('', TESTNET_ALGOD_SERVER, '')

  async getSuggestedParams() {
    return this.algod.getTransactionParams().do()
  }

  async sendRawTransaction(signedTransaction: Uint8Array): Promise<string> {
    const response = await this.algod.sendRawTransaction(signedTransaction).do()
    return response.txid
  }

  async waitForConfirmation(txId: string, waitRounds: number): Promise<void> {
    await algosdk.waitForConfirmation(this.algod, txId, waitRounds)
  }

  async getPendingTransaction(txId: string) {
    const pending = await this.algod.pendingTransactionInformation(txId).do()

    if (!pending?.txn?.txn) {
      return null
    }

    const noteBytes = pending.txn.txn.note as Uint8Array | undefined

    return {
      confirmedRound: Number(pending.confirmedRound ?? 0),
      sender: pending.txn.txn.sender.toString(),
      note: noteBytes ? textDecoder.decode(noteBytes) : null,
      poolError: pending.poolError ?? ''
    }
  }
}

export const algorandClient = new AlgorandHttpClient()
