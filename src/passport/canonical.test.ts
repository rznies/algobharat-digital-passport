import { describe, expect, it } from 'vitest'
import {
  buildCanonicalPassportPayload,
  hashCanonicalPassportPayload,
  type PassportFormValues
} from './canonical'

const basePassport: PassportFormValues = {
  fullName: 'Aarav Singh',
  passportNumber: 'P1234567',
  dateOfBirth: '1994-02-10',
  nationality: 'Indian',
  expiryDate: '2034-02-10'
}

describe('passport canonicalization', () => {
  it('builds deterministic payload and hash for same form values', async () => {
    const payloadA = buildCanonicalPassportPayload(basePassport)
    const payloadB = buildCanonicalPassportPayload({ ...basePassport })

    expect(payloadA).toEqual(payloadB)

    const hashA = await hashCanonicalPassportPayload(payloadA)
    const hashB = await hashCanonicalPassportPayload(payloadB)

    expect(hashA).toEqual(hashB)
  })
})
