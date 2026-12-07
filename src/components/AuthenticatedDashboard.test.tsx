import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { CloudWorkspace } from '../data/supabaseRepository'
import { AuthenticatedDashboard } from './AuthenticatedDashboard'

const { loadWorkspace } = vi.hoisted(() => ({ loadWorkspace: vi.fn() }))

vi.mock('../data/supabaseRepository', () => ({
  createSupabaseRepository: () => ({ loadWorkspace }),
}))

const workspace: CloudWorkspace = {
  bets: [],
  playerAliases: {},
  theme: 'light',
  preferenceUpdatedAt: '2026-12-07T00:00:00.000Z',
  migrationCompleted: true,
}

const session = {
  access_token: 'test-token',
  refresh_token: 'test-refresh',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 1890000000,
  user: {
    id: 'test-user',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
  },
} satisfies Session

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <AuthenticatedDashboard
        session={session}
        client={{} as SupabaseClient}
        onSignOut={vi.fn()}
      />
    </MemoryRouter>,
  )
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('authenticated cloud workspace status', () => {
  beforeEach(() => {
    loadWorkspace.mockReset()
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
  })

  it('keeps wager pages behind the loading state until cloud retrieval completes', async () => {
    const request = deferred<CloudWorkspace>()
    loadWorkspace.mockReturnValue(request.promise)
    renderDashboard()

    expect(screen.getByRole('heading', { name: 'Loading your private workspace' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull()

    await act(async () => request.resolve(workspace))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy())
    expect(screen.getByText('Synced')).toBeTruthy()
  })

  it('shows a cloud error with retry when initial retrieval fails', async () => {
    loadWorkspace.mockRejectedValue(new Error('Cloud unavailable'))
    renderDashboard()

    expect((await screen.findByRole('alert')).textContent).toContain('Cloud unavailable')
    expect(screen.getByRole('heading', { name: 'Your data was not synchronized' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('shows Offline and returns to Synced after reconnecting and refreshing', async () => {
    loadWorkspace.mockResolvedValue(workspace)
    renderDashboard()
    await waitFor(() => expect(screen.getByText('Synced')).toBeTruthy())

    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
    act(() => window.dispatchEvent(new Event('offline')))
    expect(screen.getByText('Offline')).toBeTruthy()

    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
    act(() => window.dispatchEvent(new Event('online')))
    await waitFor(() => expect(screen.getByText('Synced')).toBeTruthy())
  })

  it('shows Saving during manual refresh and confirms Synced only after retrieval', async () => {
    loadWorkspace.mockResolvedValue(workspace)
    renderDashboard()
    await waitFor(() => expect(screen.getByText('Synced')).toBeTruthy())

    const request = deferred<CloudWorkspace>()
    loadWorkspace.mockReturnValueOnce(request.promise)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh cloud data' }))
    expect(screen.getByText('Saving')).toBeTruthy()

    await act(async () => request.resolve(workspace))
    await waitFor(() => expect(screen.getByText('Synced')).toBeTruthy())
  })
})
