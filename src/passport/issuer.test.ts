import algosdk from 'algosdk'
import type { SuggestedParams } from 'algosdk'
import { describe, expect, it, vi } from 'vitest'
import type { WalletClient } from '../wallet/types'
import type { AlgorandClient } from '../algorand/types'
import { createPassportIssuer } from './issuer'

const suggestedParams: SuggestedParams = {
  fee: 1000,
  minFee: 1000,
  firstValid: 1,
  lastValid: 1000,
  genesisID: 'testnet-v1.0',
  genesisHash: new Uint8Array(32)
}

const textDecoder = new globalThis.TextDecoder()

describe('passport issuer', () => {
  it('creates passport anchor transaction and returns confirmed tx id', async () => {
    const account = algosdk.generateAccount()

    const getSuggestedParams = vi.fn<AlgorandClient['getSuggestedParams']>().mockResolvedValue(suggestedParams)
    const sendRawTransaction = vi.fn<AlgorandClient['sendRawTransaction']>().mockResolvedValue('TX_ABC_123')
    const waitForConfirmation = vi.fn<AlgorandClient['waitForConfirmation']>().mockResolvedValue(undefined)

    let capturedNote = ''
    const signTransaction = vi
      .fn<WalletClient['signTransaction']>()
      .mockImplementation(async (txGroups) => {
        const tx = txGroups[0][0].txn
        const noteBytes = tx.note ?? new Uint8Array()
        capturedNote = textDecoder.decode(noteBytes)

        expect(tx.sender.publicKey.length).toBe(32)
        expect(tx.payment?.amount).toBe(0n)

        return [new Uint8Array([1, 2, 3])]
      })

    const walletClient: WalletClient = {
      isConnected: true,
      connect: async () => [],
      reconnectSession: async () => [],
      disconnect: async () => undefined,
      onDisconnect: () => () => undefined,
      signTransaction
    }

    const algorandClient: AlgorandClient = {
      getSuggestedParams,
      sendRawTransaction,
      waitForConfirmation,
      getPendingTransaction: async () => null
    }

    const issuePassport = createPassportIssuer({ walletClient, algorandClient })

    const result = await issuePassport({
      accountAddress: account.addr.toString(),
      passport: {
        fullName: 'Aarav Singh',
        passportNumber: 'P1234567',
        dateOfBirth: '1994-02-10',
        nationality: 'Indian',
        expiryDate: '2034-02-10'
      }
    })

    expect(result.txId).toBe('TX_ABC_123')
    expect(result.payloadHash).toHaveLength(64)
    expect(capturedNote).toContain('ALGOBHARAT_PASSPORT_ANCHOR')
    expect(capturedNote).toContain(result.payloadHash)
    expect(getSuggestedParams).toHaveBeenCalledTimes(1)
    expect(signTransaction).toHaveBeenCalledTimes(1)
    expect(sendRawTransaction).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]))
    expect(waitForConfirmation).toHaveBeenCalledWith('TX_ABC_123', 4)
  })

  it('rejects issuance when required passport fields are missing', async () => {
    const getSuggestedParams = vi.fn<AlgorandClient['getSuggestedParams']>().mockResolvedValue(suggestedParams)
    const sendRawTransaction = vi.fn<AlgorandClient['sendRawTransaction']>().mockResolvedValue('TX_IGNORED')
    const waitForConfirmation = vi.fn<AlgorandClient['waitForConfirmation']>().mockResolvedValue(undefined)

    const walletClient: WalletClient = {
      isConnected: true,
      connect: async () => [],
      reconnectSession: async () => [],
      disconnect: async () => undefined,
      onDisconnect: () => () => undefined,
      signTransaction: async () => [new Uint8Array([1])]
    }

    const issuePassport = createPassportIssuer({
      walletClient,
      algorandClient: {
        getSuggestedParams,
        sendRawTransaction,
        waitForConfirmation,
        getPendingTransaction: async () => null
      }
    })

    await expect(
      issuePassport({
        accountAddress: algosdk.generateAccount().addr.toString(),
        passport: {
          fullName: '',
          passportNumber: 'P1234567',
          dateOfBirth: '1994-02-10',
          nationality: 'Indian',
          expiryDate: '2034-02-10'
        }
      })
    ).rejects.toThrow(/full name is required/i)

    expect(getSuggestedParams).not.toHaveBeenCalled()
    expect(sendRawTransaction).not.toHaveBeenCalled()
    expect(waitForConfirmation).not.toHaveBeenCalled()
  })
})
