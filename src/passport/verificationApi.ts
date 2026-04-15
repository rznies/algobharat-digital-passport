import type { VerifyPassportInput, VerifyPassportResult } from './verifier'

export interface VerifyPassportApiOptions {
  endpoint?: string
  fetchImpl?: typeof globalThis.fetch
}

export async function verifyPassportViaApi(
  input: VerifyPassportInput,
  options?: VerifyPassportApiOptions
): Promise<VerifyPassportResult> {
  const endpoint = options?.endpoint ?? '/api/verify-passport'
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json'
    },
    body: JSON.stringify(input)
  })

  if (!response.ok) {
    throw new Error(`Verification API request failed with status ${response.status}`)
  }

  return (await response.json()) as VerifyPassportResult
}
