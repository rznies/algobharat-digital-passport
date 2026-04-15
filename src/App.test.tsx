import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import type { AlgorandClient } from './algorand/types'
import type { WalletClient } from './wallet/types'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const createWalletMock = (overrides?: Partial<WalletClient>): WalletClient => {
  return {
    isConnected: false,
    connect: async () => [],
    reconnectSession: async () => [],
    disconnect: async () => undefined,
    onDisconnect: () => () => undefined,
    signTransaction: async () => [],
    ...overrides
  }
}

const createAlgorandMock = (overrides?: Partial<AlgorandClient>): AlgorandClient => {
  return {
    getSuggestedParams: async () => ({
      fee: 1000,
      minFee: 1000,
      firstValid: 1,
      lastValid: 1000,
      genesisHash: new Uint8Array(32)
    }),
    sendRawTransaction: async () => 'MOCK_TX_ID',
    waitForConfirmation: async () => undefined,
    getPendingTransaction: async () => null,
    ...overrides
  }
}

describe('Slice 1 - Wallet + TestNet readiness', () => {
  it('shows TestNet network badge', () => {
    render(<App walletClient={createWalletMock()} algorandClient={createAlgorandMock()} />)
    expect(screen.getByText(/network: algorand testnet/i)).toBeInTheDocument()
  })

  it('restores session on page load', async () => {
    render(
      <App
        walletClient={createWalletMock({
          reconnectSession: async () => ['TEST_ACCOUNT_1']
        })}
        algorandClient={createAlgorandMock()}
      />
    )

    await screen.findByText(/connected account/i)
    expect(screen.getByText('TEST_ACCOUNT_1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /disconnect/i })).toBeInTheDocument()
  })

  it('connects and disconnects wallet from UI actions', async () => {
    const user = userEvent.setup()
    const wallet = createWalletMock({
      connect: async () => ['TEST_ACCOUNT_2']
    })

    render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)

    await user.click(screen.getByRole('button', { name: /connect wallet/i }))

    await screen.findByText(/connected account/i)
    expect(screen.getByText('TEST_ACCOUNT_2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /disconnect/i }))
    await waitFor(() => {
      expect(screen.queryByText(/connected account/i)).not.toBeInTheDocument()
    })
  })

  it('shows readable error for non-modal connect failures', async () => {
    const user = userEvent.setup()
    const wallet = createWalletMock({
      connect: async () => {
        throw new Error('Wallet unavailable')
      }
    })

    render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)

    await user.click(screen.getByRole('button', { name: /connect wallet/i }))
    await screen.findByText(/wallet unavailable/i)
  })

  it('shows readable error when disconnect fails', async () => {
    const user = userEvent.setup()
    const wallet = createWalletMock({
      reconnectSession: async () => ['TEST_ACCOUNT_3'],
      disconnect: async () => {
        throw new Error('Disconnect failed')
      }
    })

    render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)

    await screen.findByText('TEST_ACCOUNT_3')
    await user.click(screen.getByRole('button', { name: /disconnect/i }))

    await screen.findByText(/disconnect failed/i)
    expect(screen.getByText('TEST_ACCOUNT_3')).toBeInTheDocument()
  })

  it('reconnects session correctly after refresh cycle', async () => {
    const user = userEvent.setup()
    const reconnectSession = vi
      .fn<WalletClient['reconnectSession']>()
      .mockResolvedValueOnce(['TEST_ACCOUNT_A'])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(['TEST_ACCOUNT_B'])

    const wallet = createWalletMock({
      reconnectSession,
      connect: async () => ['TEST_ACCOUNT_B']
    })

    const firstMount = render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)
    await screen.findByText('TEST_ACCOUNT_A')

    firstMount.unmount()

    const secondMount = render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)
    expect(await screen.findByRole('button', { name: /connect wallet/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /connect wallet/i }))
    await screen.findByText('TEST_ACCOUNT_B')

    secondMount.unmount()

    render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)
    await screen.findByText('TEST_ACCOUNT_B')
    expect(reconnectSession).toHaveBeenCalledTimes(3)
  })

  it('clears connected state when wallet emits disconnect after manual connect', async () => {
    const user = userEvent.setup()
    let disconnectCallback: (() => void) | undefined

    const wallet = createWalletMock({
      connect: async () => ['TEST_ACCOUNT_4'],
      onDisconnect: (handler) => {
        disconnectCallback = handler
        return () => {
          disconnectCallback = undefined
        }
      }
    })

    render(<App walletClient={wallet} algorandClient={createAlgorandMock()} />)

    await user.click(screen.getByRole('button', { name: /connect wallet/i }))
    await screen.findByText('TEST_ACCOUNT_4')

    disconnectCallback?.()

    await waitFor(() => {
      expect(screen.queryByText('TEST_ACCOUNT_4')).not.toBeInTheDocument()
      expect(screen.getByText(/wallet disconnected/i)).toBeInTheDocument()
    })
  })
})

describe('Slice 2 - Issue Passport On-Chain', () => {
  it('validates required form fields before submission', async () => {
    const user = userEvent.setup()
    const issuePassport = vi.fn().mockResolvedValue({
      txId: 'TX_VALID',
      payloadHash: 'a'.repeat(64)
    })

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_1'] })}
        algorandClient={createAlgorandMock()}
        issuePassport={issuePassport}
      />
    )

    await screen.findByText('ADDR_1')
    await user.click(screen.getByRole('button', { name: /issue passport/i }))

    expect(screen.getByText(/full name is required/i)).toBeInTheDocument()
    expect(screen.getByText(/passport number is required/i)).toBeInTheDocument()
    expect(issuePassport).not.toHaveBeenCalled()
  })

  it('shows pending and confirmed states with txId after issuance', async () => {
    const user = userEvent.setup()
    let resolveIssue: ((value: { txId: string; payloadHash: string }) => void) | undefined
    const issuePassport = vi.fn().mockImplementation(
      () =>
        new Promise<{ txId: string; payloadHash: string }>((resolve) => {
          resolveIssue = resolve
        })
    )

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_2'] })}
        algorandClient={createAlgorandMock()}
        issuePassport={issuePassport}
      />
    )

    await screen.findByText('ADDR_2')

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Singh')
    await user.type(screen.getByLabelText(/passport number/i), 'P1234567')
    await user.type(screen.getByLabelText(/date of birth/i), '1994-02-10')
    await user.type(screen.getByLabelText(/nationality/i), 'Indian')
    await user.type(screen.getByLabelText(/expiry date/i), '2034-02-10')

    await user.click(screen.getByRole('button', { name: /issue passport/i }))

    expect(screen.getByRole('button', { name: /issuing/i })).toBeDisabled()

    resolveIssue?.({ txId: 'TX_SLICE2_1', payloadHash: 'b'.repeat(64) })

    await screen.findByText(/passport issued on-chain/i)
    expect(screen.getByText('TX_SLICE2_1')).toBeInTheDocument()
  })

  it('shows readable issuance failure when transaction submission fails', async () => {
    const user = userEvent.setup()
    const issuePassport = vi.fn().mockRejectedValue(new Error('Transaction rejected'))

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_3'] })}
        algorandClient={createAlgorandMock()}
        issuePassport={issuePassport}
      />
    )

    await screen.findByText('ADDR_3')

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Singh')
    await user.type(screen.getByLabelText(/passport number/i), 'P1234567')
    await user.type(screen.getByLabelText(/date of birth/i), '1994-02-10')
    await user.type(screen.getByLabelText(/nationality/i), 'Indian')
    await user.type(screen.getByLabelText(/expiry date/i), '2034-02-10')

    await user.click(screen.getByRole('button', { name: /issue passport/i }))

    await screen.findByText(/transaction rejected/i)
  })
})

describe('Slice 3 - Verify Passport Integrity + Ownership', () => {
  it('submits txId + payload and shows VALID with reason code', async () => {
    const user = userEvent.setup()
    const verifyPassport = vi.fn().mockResolvedValue({
      status: 'VALID',
      reasonCode: 'OK',
      isValid: true
    })

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_VERIFY_1'] })}
        algorandClient={createAlgorandMock()}
        verifyPassport={verifyPassport}
      />
    )

    await screen.findByText('ADDR_VERIFY_1')

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Singh')
    await user.type(screen.getByLabelText(/passport number/i), 'P1234567')
    await user.type(screen.getByLabelText(/date of birth/i), '1994-02-10')
    await user.type(screen.getByLabelText(/nationality/i), 'Indian')
    await user.type(screen.getByLabelText(/expiry date/i), '2034-02-10')

    await user.type(screen.getByLabelText(/transaction id/i), 'TX_VERIFY_1')
    await user.type(screen.getByLabelText(/expected owner address/i), 'ADDR_VERIFY_1')

    await user.click(screen.getByRole('button', { name: /verify passport/i }))

    await screen.findByText('VALID')
    expect(screen.getByText('OK')).toBeInTheDocument()
    expect(verifyPassport).toHaveBeenCalledTimes(1)
  })

  it('shows deterministic INVALID decision and reason code', async () => {
    const user = userEvent.setup()
    const verifyPassport = vi.fn().mockResolvedValue({
      status: 'INVALID',
      reasonCode: 'HASH_MISMATCH',
      isValid: false
    })

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_VERIFY_2'] })}
        algorandClient={createAlgorandMock()}
        verifyPassport={verifyPassport}
      />
    )

    await screen.findByText('ADDR_VERIFY_2')

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Singh')
    await user.type(screen.getByLabelText(/passport number/i), 'P1234567')
    await user.type(screen.getByLabelText(/date of birth/i), '1994-02-10')
    await user.type(screen.getByLabelText(/nationality/i), 'Indian')
    await user.type(screen.getByLabelText(/expiry date/i), '2034-02-10')

    await user.type(screen.getByLabelText(/transaction id/i), 'TX_VERIFY_2')
    await user.type(screen.getByLabelText(/expected owner address/i), 'ADDR_VERIFY_2')

    await user.click(screen.getByRole('button', { name: /verify passport/i }))

    await screen.findByText('INVALID')
    expect(screen.getByText('HASH_MISMATCH')).toBeInTheDocument()
  })
})

describe('Slice 4 - Demo Polish, Tests, and Submission Pack', () => {
  it('allows copying tx evidence after successful issuance', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText
      }
    })

    const issuePassport = vi.fn().mockResolvedValue({
      txId: 'TX_COPY_1',
      payloadHash: 'c'.repeat(64)
    })

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_COPY_1'] })}
        algorandClient={createAlgorandMock()}
        issuePassport={issuePassport}
      />
    )

    await screen.findByText('ADDR_COPY_1')

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Singh')
    await user.type(screen.getByLabelText(/passport number/i), 'P1234567')
    await user.type(screen.getByLabelText(/date of birth/i), '1994-02-10')
    await user.type(screen.getByLabelText(/nationality/i), 'Indian')
    await user.type(screen.getByLabelText(/expiry date/i), '2034-02-10')

    await user.click(screen.getByRole('button', { name: /issue passport/i }))

    await screen.findByText(/passport issued on-chain/i)

    const copyButtons = screen.getAllByRole('button', { name: /^copy$/i })
    await user.click(copyButtons[0])

    expect(writeText).toHaveBeenCalledWith('TX_COPY_1')
    await screen.findByText(/tx id: copied/i)
  })

  it('shows retry for failed verification and succeeds on retry', async () => {
    const user = userEvent.setup()
    const verifyPassport = vi
      .fn()
      .mockRejectedValueOnce(new Error('Temporarily unavailable'))
      .mockResolvedValueOnce({
        status: 'VALID',
        reasonCode: 'OK',
        isValid: true
      })

    render(
      <App
        walletClient={createWalletMock({ reconnectSession: async () => ['ADDR_RETRY_1'] })}
        algorandClient={createAlgorandMock()}
        verifyPassport={verifyPassport}
      />
    )

    await screen.findByText('ADDR_RETRY_1')

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Singh')
    await user.type(screen.getByLabelText(/passport number/i), 'P1234567')
    await user.type(screen.getByLabelText(/date of birth/i), '1994-02-10')
    await user.type(screen.getByLabelText(/nationality/i), 'Indian')
    await user.type(screen.getByLabelText(/expiry date/i), '2034-02-10')
    await user.type(screen.getByLabelText(/transaction id/i), 'TX_RETRY_1')
    await user.type(screen.getByLabelText(/expected owner address/i), 'ADDR_RETRY_1')

    await user.click(screen.getByRole('button', { name: /verify passport/i }))
    await screen.findByText(/temporarily unavailable/i)

    await user.click(screen.getByRole('button', { name: /retry verification/i }))
    await screen.findByText('VALID')

    expect(verifyPassport).toHaveBeenCalledTimes(2)
  })
})
