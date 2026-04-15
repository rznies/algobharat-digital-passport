import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import type { WalletClient } from './wallet/types'

afterEach(() => {
  cleanup()
})

const createWalletMock = (overrides?: Partial<WalletClient>): WalletClient => {
  return {
    isConnected: false,
    connect: async () => [],
    reconnectSession: async () => [],
    disconnect: async () => undefined,
    onDisconnect: () => () => undefined,
    ...overrides
  }
}

describe('Slice 1 - Wallet + TestNet readiness', () => {
  it('shows TestNet network badge', () => {
    render(<App walletClient={createWalletMock()} />)
    expect(screen.getByText(/network: algorand testnet/i)).toBeInTheDocument()
  })

  it('restores session on page load', async () => {
    render(
      <App
        walletClient={createWalletMock({
          reconnectSession: async () => ['TEST_ACCOUNT_1']
        })}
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

    render(<App walletClient={wallet} />)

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

    render(<App walletClient={wallet} />)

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

    render(<App walletClient={wallet} />)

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

    const firstMount = render(<App walletClient={wallet} />)
    await screen.findByText('TEST_ACCOUNT_A')

    firstMount.unmount()

    const secondMount = render(<App walletClient={wallet} />)
    expect(await screen.findByRole('button', { name: /connect wallet/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /connect wallet/i }))
    await screen.findByText('TEST_ACCOUNT_B')

    secondMount.unmount()

    render(<App walletClient={wallet} />)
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

    render(<App walletClient={wallet} />)

    await user.click(screen.getByRole('button', { name: /connect wallet/i }))
    await screen.findByText('TEST_ACCOUNT_4')

    disconnectCallback?.()

    await waitFor(() => {
      expect(screen.queryByText('TEST_ACCOUNT_4')).not.toBeInTheDocument()
      expect(screen.getByText(/wallet disconnected/i)).toBeInTheDocument()
    })
  })
})
