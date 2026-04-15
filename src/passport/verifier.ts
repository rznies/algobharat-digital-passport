import type { AlgorandClient } from '../algorand/types'
import {
  hashCanonicalPassportPayload,
  type CanonicalPassportPayload,
  type PassportFormValues,
  buildCanonicalPassportPayload
} from './canonical'

const PASSPORT_ANCHOR_PREFIX = 'ALGOBHARAT_PASSPORT_ANCHOR'

export type PassportVerificationStatus = 'VALID' | 'INVALID'

export type PassportVerificationReasonCode =
  | 'OK'
  | 'TX_NOT_FOUND'
  | 'TX_NOT_CONFIRMED'
  | 'TX_POOL_ERROR'
  | 'OWNER_MISMATCH'
  | 'INVALID_ANCHOR_NOTE'
  | 'HASH_MISMATCH'

export interface VerifyPassportInput {
  txId: string
  expectedOwnerAddress: string
  payload: PassportFormValues | CanonicalPassportPayload
}

export interface VerifyPassportResult {
  status: PassportVerificationStatus
  reasonCode: PassportVerificationReasonCode
  isValid: boolean
}

export interface PassportVerifierDependencies {
  algorandClient: AlgorandClient
}

function toCanonicalPayload(payload: VerifyPassportInput['payload']): CanonicalPassportPayload {
  if ('schemaVersion' in payload) {
    return payload
  }
  return buildCanonicalPassportPayload(payload)
}

function invalid(reasonCode: Exclude<PassportVerificationReasonCode, 'OK'>): VerifyPassportResult {
  return {
    status: 'INVALID',
    reasonCode,
    isValid: false
  }
}

export function createPassportVerifier(dependencies: PassportVerifierDependencies) {
  return async function verifyPassport(input: VerifyPassportInput): Promise<VerifyPassportResult> {
    let pending
    try {
      pending = await dependencies.algorandClient.getPendingTransaction(input.txId)
    } catch (error: unknown) {
      const maybeStatus = (error as { status?: number; response?: { status?: number } })
      const status = maybeStatus.status ?? maybeStatus.response?.status
      const message = error instanceof Error ? error.message.toLowerCase() : ''
      const isNotFound =
        status === 404 ||
        message.includes('not found') ||
        message.includes('no transaction') ||
        message.includes('cannot find')

      if (isNotFound) {
        return invalid('TX_NOT_FOUND')
      }

      throw error
    }

    if (!pending) return invalid('TX_NOT_FOUND')

    if (pending.poolError) return invalid('TX_POOL_ERROR')
    if (!pending.confirmedRound || pending.confirmedRound <= 0) return invalid('TX_NOT_CONFIRMED')
    if (pending.sender !== input.expectedOwnerAddress) return invalid('OWNER_MISMATCH')
    if (!pending.note) return invalid('INVALID_ANCHOR_NOTE')

    let notePayloadHash: string | undefined
    let noteKind: string | undefined
    try {
      const noteObject = JSON.parse(pending.note) as { kind?: string; payloadHash?: string }
      noteKind = noteObject.kind
      notePayloadHash = noteObject.payloadHash
    } catch {
      return invalid('INVALID_ANCHOR_NOTE')
    }

    if (noteKind !== PASSPORT_ANCHOR_PREFIX || !notePayloadHash) {
      return invalid('INVALID_ANCHOR_NOTE')
    }

    const canonicalPayload = toCanonicalPayload(input.payload)
    const expectedHash = await hashCanonicalPassportPayload(canonicalPayload)

    if (expectedHash !== notePayloadHash) return invalid('HASH_MISMATCH')

    return {
      status: 'VALID',
      reasonCode: 'OK',
      isValid: true
    }
  }
}
