import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { AlgorandClient } from './algorand/types'
import {
  createPassportIssuer,
  type IssuePassportInput,
  type IssuePassportResult
} from './passport/issuer'
import {
  createPassportVerifier,
  type VerifyPassportInput,
  type VerifyPassportResult
} from './passport/verifier'
import {
  validatePassportForm,
  type PassportFormValues,
  type PassportValidationResult
} from './passport/canonical'
import type { WalletClient, WalletUnsubscribe } from './wallet/types'

const NETWORK_LABEL = 'Algorand TestNet'
const MODAL_CLOSED_ERROR_TYPE = 'CONNECT_MODAL_CLOSED'

type AppProps = {
  walletClient: WalletClient
  algorandClient: AlgorandClient
  issuePassport?: (input: IssuePassportInput) => Promise<IssuePassportResult>
  verifyPassport?: (input: VerifyPassportInput) => Promise<VerifyPassportResult>
}

const EMPTY_PASSPORT_FORM: PassportFormValues = {
  fullName: '',
  passportNumber: '',
  dateOfBirth: '',
  nationality: '',
  expiryDate: ''
}

type PassportValidationErrors = Partial<Record<keyof PassportFormValues, string>>

type CopyStatus = {
  txId: string | null
  payloadHash: string | null
  verification: string | null
}

const EMPTY_COPY_STATUS: CopyStatus = {
  txId: null,
  payloadHash: null,
  verification: null
}

export function App({ walletClient, algorandClient, issuePassport, verifyPassport }: AppProps) {
  const [accountAddress, setAccountAddress] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [passportForm, setPassportForm] = useState<PassportFormValues>(EMPTY_PASSPORT_FORM)
  const [passportErrors, setPassportErrors] = useState<PassportValidationErrors>({})
  const [issuanceState, setIssuanceState] = useState<'idle' | 'pending' | 'confirmed' | 'error'>('idle')
  const [issuanceError, setIssuanceError] = useState<string | null>(null)
  const [issuedTxId, setIssuedTxId] = useState<string | null>(null)
  const [issuedPayloadHash, setIssuedPayloadHash] = useState<string | null>(null)
  const [verificationTxId, setVerificationTxId] = useState('')
  const [verificationOwnerAddress, setVerificationOwnerAddress] = useState('')
  const [verificationState, setVerificationState] = useState<'idle' | 'pending' | 'done' | 'error'>('idle')
  const [verificationResult, setVerificationResult] = useState<VerifyPassportResult | null>(null)
  const [verificationError, setVerificationError] = useState<string | null>(null)
  const [copyStatus, setCopyStatus] = useState<CopyStatus>(EMPTY_COPY_STATUS)
  const unsubscribeDisconnectRef = useRef<WalletUnsubscribe | undefined>(undefined)

  const issuePassportHandler = useMemo(
    () => issuePassport ?? createPassportIssuer({ walletClient, algorandClient }),
    [issuePassport, walletClient, algorandClient]
  )

  const verifyPassportHandler = useMemo(
    () => verifyPassport ?? createPassportVerifier({ algorandClient }),
    [verifyPassport, algorandClient]
  )

  const attachDisconnectHandler = () => {
    if (unsubscribeDisconnectRef.current) return
    unsubscribeDisconnectRef.current = walletClient.onDisconnect(() => {
      setAccountAddress(null)
    })
  }

  useEffect(() => {
    let isMounted = true

    walletClient
      .reconnectSession()
      .then((accounts) => {
        if (!isMounted) return
        setErrorMessage(null)
        if (accounts.length > 0) {
          attachDisconnectHandler()
          setAccountAddress(accounts[0])
        }
      })
      .catch((error: unknown) => {
        if (!isMounted) return
        const message = error instanceof Error ? error.message : 'Unable to reconnect session'
        setErrorMessage(message)
      })

    return () => {
      isMounted = false
      unsubscribeDisconnectRef.current?.()
      unsubscribeDisconnectRef.current = undefined
    }
    // attachDisconnectHandler only depends on walletClient and ref state,
    // both captured by this effect lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletClient])

  const isConnected = useMemo(() => Boolean(accountAddress), [accountAddress])

  const handlePassportFieldChange = (field: keyof PassportFormValues, value: string) => {
    setPassportForm((current) => ({
      ...current,
      [field]: value
    }))

    if (passportErrors[field]) {
      setPassportErrors((current) => {
        const next = { ...current }
        delete next[field]
        return next
      })
    }
  }

  const handleDisconnect = async () => {
    try {
      setErrorMessage(null)
      await walletClient.disconnect()
      setAccountAddress(null)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to disconnect wallet'
      setErrorMessage(message)
    }
  }

  const handleConnect = async () => {
    try {
      setErrorMessage(null)
      const accounts = await walletClient.connect()
      attachDisconnectHandler()
      setAccountAddress(accounts[0] ?? null)
    } catch (error: unknown) {
      const maybeData = (error as { data?: { type?: string } })?.data
      if (maybeData?.type === MODAL_CLOSED_ERROR_TYPE) return

      const message = error instanceof Error ? error.message : 'Failed to connect wallet'
      setErrorMessage(message)
    }
  }

  const copyEvidence = async (key: keyof CopyStatus, text: string) => {
    if (!globalThis.navigator?.clipboard) {
      setCopyStatus((current) => ({
        ...current,
        [key]: 'Clipboard unavailable in this browser'
      }))
      return
    }

    try {
      await globalThis.navigator.clipboard.writeText(text)
      setCopyStatus((current) => ({
        ...current,
        [key]: 'Copied'
      }))
    } catch {
      setCopyStatus((current) => ({
        ...current,
        [key]: 'Failed to copy'
      }))
    }
  }

  const runIssuePassport = async () => {
    const validation: PassportValidationResult = validatePassportForm(passportForm)
    setPassportErrors(validation.errors)
    if (!validation.isValid) return

    if (!accountAddress) {
      setIssuanceState('error')
      setIssuanceError('Connect wallet to issue passport')
      return
    }

    try {
      setIssuanceState('pending')
      setIssuanceError(null)
      setIssuedTxId(null)
      setIssuedPayloadHash(null)
      setCopyStatus((current) => ({ ...current, txId: null, payloadHash: null }))

      const result = await issuePassportHandler({
        accountAddress,
        passport: passportForm
      })

      setIssuedTxId(result.txId)
      setIssuedPayloadHash(result.payloadHash)
      setIssuanceState('confirmed')
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to issue passport'
      setIssuanceState('error')
      setIssuanceError(message)
    }
  }

  const runVerifyPassport = async () => {
    const validation: PassportValidationResult = validatePassportForm(passportForm)
    setPassportErrors(validation.errors)
    if (!validation.isValid) return

    if (!verificationTxId.trim()) {
      setVerificationState('error')
      setVerificationError('Transaction ID is required for verification')
      return
    }

    if (!verificationOwnerAddress.trim()) {
      setVerificationState('error')
      setVerificationError('Expected owner address is required for verification')
      return
    }

    try {
      setVerificationState('pending')
      setVerificationError(null)
      setVerificationResult(null)
      setCopyStatus((current) => ({ ...current, verification: null }))

      const result = await verifyPassportHandler({
        txId: verificationTxId.trim(),
        expectedOwnerAddress: verificationOwnerAddress.trim(),
        payload: passportForm
      })

      setVerificationResult(result)
      setVerificationState('done')
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to verify passport'
      setVerificationState('error')
      setVerificationError(message)
    }
  }

  const handleIssuePassport = async (event: FormEvent) => {
    event.preventDefault()
    await runIssuePassport()
  }

  const handleVerifyPassport = async (event: FormEvent) => {
    event.preventDefault()
    await runVerifyPassport()
  }

  return (
    <main className="shell">
      <section className="hero">
        <h1>Digital Passport MVP</h1>
        <p>
          Slice 1: Wallet connectivity and TestNet readiness for issuing AI-agent passports.
        </p>
      </section>

      <section className="card" aria-label="wallet section">
        <div className="row">
          <span className="badge ok">Network: {NETWORK_LABEL}</span>
          <span className={`badge ${isConnected ? 'ok' : 'warn'}`}>
            {isConnected ? 'Wallet connected' : 'Wallet disconnected'}
          </span>
          {isConnected ? (
            <button className="secondary" onClick={handleDisconnect}>
              Disconnect
            </button>
          ) : (
            <button className="primary" onClick={handleConnect}>
              Connect Wallet
            </button>
          )}
        </div>

        <div className="meta">
          {accountAddress && (
            <div>
              <strong>Connected account:</strong> <span className="mono">{accountAddress}</span>
            </div>
          )}
          {errorMessage && <div className="error">{errorMessage}</div>}
          {errorMessage && !isConnected && (
            <button className="secondary" onClick={handleConnect}>
              Retry Connect
            </button>
          )}
        </div>
      </section>

      <section className="card passport" aria-label="passport issuance section">
        <h2>Issue Passport On-Chain</h2>
        <form className="passport-form" onSubmit={handleIssuePassport} noValidate>
          <label>
            Full name
            <input
              type="text"
              value={passportForm.fullName}
              onChange={(event) => handlePassportFieldChange('fullName', event.target.value)}
            />
            {passportErrors.fullName && <span className="error">{passportErrors.fullName}</span>}
          </label>

          <label>
            Passport number
            <input
              type="text"
              value={passportForm.passportNumber}
              onChange={(event) => handlePassportFieldChange('passportNumber', event.target.value)}
            />
            {passportErrors.passportNumber && <span className="error">{passportErrors.passportNumber}</span>}
          </label>

          <label>
            Date of birth
            <input
              type="date"
              value={passportForm.dateOfBirth}
              onChange={(event) => handlePassportFieldChange('dateOfBirth', event.target.value)}
            />
            {passportErrors.dateOfBirth && <span className="error">{passportErrors.dateOfBirth}</span>}
          </label>

          <label>
            Nationality
            <input
              type="text"
              value={passportForm.nationality}
              onChange={(event) => handlePassportFieldChange('nationality', event.target.value)}
            />
            {passportErrors.nationality && <span className="error">{passportErrors.nationality}</span>}
          </label>

          <label>
            Expiry date
            <input
              type="date"
              value={passportForm.expiryDate}
              onChange={(event) => handlePassportFieldChange('expiryDate', event.target.value)}
            />
            {passportErrors.expiryDate && <span className="error">{passportErrors.expiryDate}</span>}
          </label>

          <button className="primary" type="submit" disabled={issuanceState === 'pending'}>
            {issuanceState === 'pending' ? 'Issuing...' : 'Issue Passport'}
          </button>
        </form>

        <div className="meta">
          {issuanceState === 'pending' && <div>Issuing passport on TestNet...</div>}
          {issuanceState === 'confirmed' && (
            <>
              <div className="ok-text">Passport issued on-chain.</div>
              {issuedTxId && (
                <div className="evidence-row">
                  <strong>Transaction ID:</strong> <span className="mono">{issuedTxId}</span>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => void copyEvidence('txId', issuedTxId)}
                  >
                    Copy
                  </button>
                </div>
              )}
              {issuedPayloadHash && (
                <div className="evidence-row">
                  <strong>Payload hash:</strong> <span className="mono">{issuedPayloadHash}</span>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => void copyEvidence('payloadHash', issuedPayloadHash)}
                  >
                    Copy
                  </button>
                </div>
              )}
              {copyStatus.txId && <div className="meta-note">Tx ID: {copyStatus.txId}</div>}
              {copyStatus.payloadHash && <div className="meta-note">Payload hash: {copyStatus.payloadHash}</div>}
            </>
          )}
          {issuanceState === 'error' && issuanceError && (
            <div className="retry-block">
              <div className="error">{issuanceError}</div>
              <button type="button" className="secondary" onClick={() => void runIssuePassport()}>
                Retry Issuance
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="card passport" aria-label="passport verification section">
        <h2>Verify Passport Integrity + Ownership</h2>
        <form className="passport-form" onSubmit={handleVerifyPassport} noValidate>
          <label>
            Transaction ID
            <input
              type="text"
              value={verificationTxId}
              onChange={(event) => setVerificationTxId(event.target.value)}
            />
          </label>

          <label>
            Expected owner address
            <input
              type="text"
              value={verificationOwnerAddress}
              onChange={(event) => setVerificationOwnerAddress(event.target.value)}
            />
          </label>

          <button className="primary" type="submit" disabled={verificationState === 'pending'}>
            {verificationState === 'pending' ? 'Verifying...' : 'Verify Passport'}
          </button>
        </form>

        <div className="meta">
          {verificationState === 'pending' && <div>Verifying transaction and payload integrity...</div>}
          {verificationResult && (
            <>
              <div className={verificationResult.isValid ? 'ok-text' : 'error'}>{verificationResult.status}</div>
              <div>
                <strong>Reason code:</strong> <span className="mono">{verificationResult.reasonCode}</span>
              </div>
              <div>
                <strong>Machine-readable output:</strong>{' '}
                <span className="mono">{JSON.stringify(verificationResult)}</span>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={() => void copyEvidence('verification', JSON.stringify(verificationResult))}
              >
                Copy Verification JSON
              </button>
              {copyStatus.verification && <div className="meta-note">Verification: {copyStatus.verification}</div>}
            </>
          )}
          {verificationState === 'error' && verificationError && (
            <div className="retry-block">
              <div className="error">{verificationError}</div>
              <button type="button" className="secondary" onClick={() => void runVerifyPassport()}>
                Retry Verification
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
