import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { AuthenticationGate } from './App'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'

vi.mock('./components/PublicDashboard', () => ({
  PublicDashboard: () => <main><h1>Public read-only dashboard</h1></main>,
}))
vi.mock('./components/AuthenticatedDashboard', () => ({
  AuthenticatedDashboard: () => <main><h1>Private administrator workspace</h1></main>,
}))

function makeUnauthenticatedClient() {
  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
  }
  return client as unknown as SupabaseClient
}

function AuthProbe() {
  const { status, signOut } = useAuth()
  return <div><span>{status}</span><button type="button" onClick={() => void signOut()}>Sign out</button></div>
}

describe('protected dashboard routes', () => {
  it('renders the public dashboard on deep links without requiring authentication', async () => {
    const client = makeUnauthenticatedClient()
    render(
      <MemoryRouter initialEntries={['/history']}>
        <AuthProvider client={client}><AuthenticationGate /></AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Public read-only dashboard' })).toBeTruthy())
    expect(screen.queryByRole('heading', { name: 'Private administrator workspace' })).toBeNull()
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('does not mount an authenticated workspace for an authenticated non-admin', async () => {
    const session = {
      access_token: 'other-user-token',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 1890000000,
      user: { id: 'other-user', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00.000Z' },
    } satisfies Session
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
        signInWithPassword: vi.fn(),
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
      rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
    } as unknown as SupabaseClient
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AuthProvider client={client}><AuthenticationGate /></AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Public read-only dashboard' })).toBeTruthy())
    expect(screen.queryByRole('heading', { name: 'Private administrator workspace' })).toBeNull()
  })

  it('waits for database authorization before mounting private administrator data', async () => {
    const session = {
      access_token: 'admin-token',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 1890000000,
      user: { id: 'admin-test-user', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00.000Z' },
    } satisfies Session
    let resolveAuthorization!: (value: { data: boolean; error: null }) => void
    const authorization = new Promise<{ data: boolean; error: null }>((resolve) => { resolveAuthorization = resolve })
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
        signInWithPassword: vi.fn(),
        signOut: vi.fn().mockResolvedValue({ error: null }),
      },
      rpc: vi.fn().mockReturnValue(authorization),
    } as unknown as SupabaseClient
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AuthProvider client={client}><AuthenticationGate /></AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Verifying administrator access' })).toBeTruthy())
    expect(screen.queryByRole('heading', { name: 'Private administrator workspace' })).toBeNull()
    resolveAuthorization({ data: true, error: null })
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Private administrator workspace' })).toBeTruthy())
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
      rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    } as unknown as SupabaseClient
    render(<AuthProvider client={client}><AuthProbe /></AuthProvider>)

    await waitFor(() => expect(screen.getByText('authenticated')).toBeTruthy())
    screen.getByRole('button', { name: 'Sign out' }).click()
    await waitFor(() => expect(screen.getByText('unauthenticated')).toBeTruthy())
  })
})
