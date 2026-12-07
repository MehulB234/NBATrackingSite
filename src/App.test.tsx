import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { AuthenticationGate } from './App'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'

function makeUnauthenticatedClient() {
  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
  }
  return client as unknown as SupabaseClient
}

function AuthProbe() {
  const { status, signOut } = useAuth()
  return <div><span>{status}</span><button type="button" onClick={() => void signOut()}>Sign out</button></div>
}

describe('protected dashboard routes', () => {
  it('does not render private dashboard data on a deep link before authentication', async () => {
    const client = makeUnauthenticatedClient()
    render(
      <MemoryRouter initialEntries={['/history']}>
        <AuthProvider client={client}><AuthenticationGate /></AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy())
    expect(screen.queryByText(/146 wagers/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Market Analytics/ })).toBeNull()
  })

  it('restores a valid Supabase session and clears it on logout', async () => {
    const session = {
      access_token: 'test-token',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 1890000000,
      user: { id: 'test-user', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00.000Z' },
    } satisfies Session
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
        signInWithPassword: vi.fn(),
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
    } as unknown as SupabaseClient
    render(<AuthProvider client={client}><AuthProbe /></AuthProvider>)

    await waitFor(() => expect(screen.getByText('authenticated')).toBeTruthy())
    screen.getByRole('button', { name: 'Sign out' }).click()
    await waitFor(() => expect(screen.getByText('unauthenticated')).toBeTruthy())
  })
})
