import algosdk from 'algosdk'
import type { AlgorandClient } from './types'

const TESTNET_ALGOD_SERVER = 'https://testnet-api.algonode.cloud'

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
}

export const algorandClient = new AlgorandHttpClient()
