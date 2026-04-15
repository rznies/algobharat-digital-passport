import { describe, expect, it, vi } from 'vitest'
import type { AlgorandClient, AlgorandPendingTransaction } from '../algorand/types'
import { buildCanonicalPassportPayload, hashCanonicalPassportPayload } from './canonical'
import { createPassportVerifier } from './verifier'

const basePayload = buildCanonicalPassportPayload({
  fullName: 'Aarav Singh',
  passportNumber: 'P1234567',
  dateOfBirth: '1994-02-10',
  nationality: 'Indian',
  expiryDate: '2034-02-10'
})

function pendingWith(overrides?: Partial<AlgorandPendingTransaction>): AlgorandPendingTransaction {
  return {
    confirmedRound: 100,
    sender: 'OWNER_ADDR_1',
    note: '{}',
    poolError: '',
    ...overrides
  }
}

describe('passport verifier', () => {
  it('returns VALID when tx is confirmed, owner matches, and hash matches', async () => {
    const payloadHash = await hashCanonicalPassportPayload(basePayload)
    const getPendingTransaction = vi
      .fn<AlgorandClient['getPendingTransaction']>()
      .mockResolvedValue(
        pendingWith({
          note: JSON.stringify({
            kind: 'ALGOBHARAT_PASSPORT_ANCHOR',
            schemaVersion: 1,
            payloadHash
          })
        })
      )

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_VALID_1',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('VALID')
    expect(result.reasonCode).toBe('OK')
    expect(result.isValid).toBe(true)
  })

  it('returns INVALID when transaction is not confirmed', async () => {
    const getPendingTransaction = vi
      .fn<AlgorandClient['getPendingTransaction']>()
      .mockResolvedValue(pendingWith({ confirmedRound: 0 }))

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_UNCONFIRMED',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('INVALID')
    expect(result.reasonCode).toBe('TX_NOT_CONFIRMED')
    expect(result.isValid).toBe(false)
  })

  it('returns INVALID when sender does not match expected owner', async () => {
    const payloadHash = await hashCanonicalPassportPayload(basePayload)
    const getPendingTransaction = vi
      .fn<AlgorandClient['getPendingTransaction']>()
      .mockResolvedValue(
        pendingWith({
          sender: 'OWNER_ADDR_2',
          note: JSON.stringify({
            kind: 'ALGOBHARAT_PASSPORT_ANCHOR',
            schemaVersion: 1,
            payloadHash
          })
        })
      )

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_OWNER_MISMATCH',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('INVALID')
    expect(result.reasonCode).toBe('OWNER_MISMATCH')
    expect(result.isValid).toBe(false)
  })

  it('returns INVALID when payload hash does not match anchor note', async () => {
    const getPendingTransaction = vi
      .fn<AlgorandClient['getPendingTransaction']>()
      .mockResolvedValue(
        pendingWith({
          note: JSON.stringify({
            kind: 'ALGOBHARAT_PASSPORT_ANCHOR',
            schemaVersion: 1,
            payloadHash: 'f'.repeat(64)
          })
        })
      )

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_HASH_MISMATCH',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('INVALID')
    expect(result.reasonCode).toBe('HASH_MISMATCH')
    expect(result.isValid).toBe(false)
  })

  it('returns INVALID when pending transaction lookup reports not found', async () => {
    const getPendingTransaction = vi.fn<AlgorandClient['getPendingTransaction']>().mockRejectedValue(
      new Error('transaction not found')
    )

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_MISSING',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('INVALID')
    expect(result.reasonCode).toBe('TX_NOT_FOUND')
    expect(result.isValid).toBe(false)
  })

  it('returns INVALID when note is malformed JSON', async () => {
    const getPendingTransaction = vi
      .fn<AlgorandClient['getPendingTransaction']>()
      .mockResolvedValue(pendingWith({ note: '{bad-json' }))

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_BAD_NOTE',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('INVALID')
    expect(result.reasonCode).toBe('INVALID_ANCHOR_NOTE')
    expect(result.isValid).toBe(false)
  })

  it('returns INVALID when transaction has pool error', async () => {
    const getPendingTransaction = vi
      .fn<AlgorandClient['getPendingTransaction']>()
      .mockResolvedValue(pendingWith({ poolError: 'overspend' }))

    const verifyPassport = createPassportVerifier({
      algorandClient: {
        getSuggestedParams: vi.fn(),
        sendRawTransaction: vi.fn(),
        waitForConfirmation: vi.fn(),
        getPendingTransaction
      }
    })

    const result = await verifyPassport({
      txId: 'TX_POOL_ERR',
      expectedOwnerAddress: 'OWNER_ADDR_1',
      payload: basePayload
    })

    expect(result.status).toBe('INVALID')
    expect(result.reasonCode).toBe('TX_POOL_ERROR')
    expect(result.isValid).toBe(false)
  })
})
