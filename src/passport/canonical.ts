export interface PassportFormValues {
  fullName: string
  passportNumber: string
  dateOfBirth: string
  nationality: string
  expiryDate: string
}

export interface CanonicalPassportPayload {
  schemaVersion: number
  fullName: string
  passportNumber: string
  dateOfBirth: string
  nationality: string
  expiryDate: string
}

export interface PassportValidationResult {
  isValid: boolean
  errors: Partial<Record<keyof PassportFormValues, string>>
}

export function buildCanonicalPassportPayload(
  formValues: PassportFormValues
): CanonicalPassportPayload {
  return {
    schemaVersion: 1,
    fullName: formValues.fullName.trim(),
    passportNumber: formValues.passportNumber.trim().toUpperCase(),
    dateOfBirth: formValues.dateOfBirth.trim(),
    nationality: formValues.nationality.trim().toUpperCase(),
    expiryDate: formValues.expiryDate.trim()
  }
}

export function validatePassportForm(values: PassportFormValues): PassportValidationResult {
  const errors: Partial<Record<keyof PassportFormValues, string>> = {}

  if (!values.fullName.trim()) errors.fullName = 'Full name is required'
  if (!values.passportNumber.trim()) errors.passportNumber = 'Passport number is required'
  if (!values.dateOfBirth.trim()) errors.dateOfBirth = 'Date of birth is required'
  if (!values.nationality.trim()) errors.nationality = 'Nationality is required'
  if (!values.expiryDate.trim()) errors.expiryDate = 'Expiry date is required'

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function hashCanonicalPassportPayload(payload: CanonicalPassportPayload): Promise<string> {
  const encoder = new globalThis.TextEncoder()
  const data = encoder.encode(JSON.stringify(payload))
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
  return toHex(new Uint8Array(digest))
}
