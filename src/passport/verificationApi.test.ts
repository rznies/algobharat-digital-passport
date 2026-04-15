import { describe, expect, it, vi } from 'vitest'
import type { VerifyPassportInput } from './verifier'
import { verifyPassportViaApi } from './verificationApi'

const verifyInput: VerifyPassportInput = {
  txId: 'TX_API_1',
  expectedOwnerAddress: 'OWNER_API_1',
  payload: {
    fullName: 'Aarav Singh',
    passportNumber: 'P1234567',
    dateOfBirth: '1994-02-10',
    nationality: 'Indian',
    expiryDate: '2034-02-10'
  }
}

describe('verifyPassportViaApi', () => {
  it('posts verification payload and returns machine-readable result', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: 'VALID',
        reasonCode: 'OK',
        isValid: true
      })
    })

    const result = await verifyPassportViaApi(verifyInput, {
      endpoint: '/api/verify-passport',
      fetchImpl
    })

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledWith('/api/verify-passport', {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(verifyInput)
    })
    expect(result).toEqual({
      status: 'VALID',
      reasonCode: 'OK',
      isValid: true
    })
  })

  it('throws readable error when API call fails', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({})
    })

    await expect(
      verifyPassportViaApi(verifyInput, {
        endpoint: '/api/verify-passport',
        fetchImpl
      })
    ).rejects.toThrow(/status 503/i)
  })
})
