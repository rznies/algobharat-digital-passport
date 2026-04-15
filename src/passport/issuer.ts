import algosdk from 'algosdk'
import type { AlgorandClient } from '../algorand/types'
import type { WalletClient, WalletSignerTransaction } from '../wallet/types'
import {
  buildCanonicalPassportPayload,
  hashCanonicalPassportPayload,
  type PassportFormValues,
  validatePassportForm
} from './canonical'

const PASSPORT_ANCHOR_PREFIX = 'ALGOBHARAT_PASSPORT_ANCHOR'
const textEncoder = new globalThis.TextEncoder()

export interface IssuePassportInput {
  accountAddress: string
  passport: PassportFormValues
}

export interface IssuePassportResult {
  txId: string
  payloadHash: string
}

export interface PassportIssuerDependencies {
  walletClient: WalletClient
  algorandClient: AlgorandClient
}

export function createPassportIssuer(dependencies: PassportIssuerDependencies) {
  return async function issuePassport(input: IssuePassportInput): Promise<IssuePassportResult> {
    const validation = validatePassportForm(input.passport)
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0]
      throw new Error(firstError ?? 'Invalid passport details')
    }

    const canonicalPayload = buildCanonicalPassportPayload(input.passport)
    const payloadHash = await hashCanonicalPassportPayload(canonicalPayload)

    const noteObject = {
      kind: PASSPORT_ANCHOR_PREFIX,
      schemaVersion: canonicalPayload.schemaVersion,
      payloadHash
    }

    const noteBytes = textEncoder.encode(JSON.stringify(noteObject))
    const note = Uint8Array.from(noteBytes)
    const suggestedParams = await dependencies.algorandClient.getSuggestedParams()

    const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
      sender: input.accountAddress,
      receiver: input.accountAddress,
      amount: 0,
      note,
      suggestedParams
    })

    const txGroups: WalletSignerTransaction[][] = [[{ txn }]]
    const signedTransactions = await dependencies.walletClient.signTransaction(txGroups, input.accountAddress)

    const signedTransaction = signedTransactions[0]
    if (!signedTransaction) {
      throw new Error('Wallet did not return a signed transaction')
    }

    const txId = await dependencies.algorandClient.sendRawTransaction(signedTransaction)
    await dependencies.algorandClient.waitForConfirmation(txId, 4)

    return {
      txId,
      payloadHash
    }
  }
}
