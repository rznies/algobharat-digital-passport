import { useEffect, useMemo, useRef, useState } from 'react'
import type { WalletClient, WalletUnsubscribe } from './wallet/types'

const NETWORK_LABEL = 'Algorand TestNet'
const MODAL_CLOSED_ERROR_TYPE = 'CONNECT_MODAL_CLOSED'

type AppProps = {
  walletClient: WalletClient
}

export function App({ walletClient }: AppProps) {
  const [accountAddress, setAccountAddress] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const unsubscribeDisconnectRef = useRef<WalletUnsubscribe | undefined>(undefined)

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
        </div>
      </section>
    </main>
  )
}
