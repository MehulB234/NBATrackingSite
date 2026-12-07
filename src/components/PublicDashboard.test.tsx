import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PUBLIC_THEME_STORAGE_KEY } from '../utils/publicPreferences'
import { PublicDashboard } from './PublicDashboard'

const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
const originalOnlineDescriptor = Object.getOwnPropertyDescriptor(window.navigator, 'onLine')

const publicWager = {
  id: 'public-pending-test',
  date: '2026-12-06',
  original_player_name: 'Jalen Brunson',
  canonical_player_name: 'Jalen Brunson',
  original_pick: 'Jalen Brunson over 25.5 points',
  market: 'PTS',
  direction: 'over',
  line: 25.5,
  odds_american: -115,
  stake_units: 1,
  result: 'pending',
  classification: 'official',
  is_dejuicer_parlay: false,
  is_hook_loss: false,
  overnight: true,
  collaborators: ['A1'],
  sportsbook: 'Test Sportsbook',
}

function renderPublic(initialPath = '/history') {
  const client = {
    rpc: vi.fn().mockResolvedValue({ data: [{ wager: publicWager }], error: null }),
  } as unknown as SupabaseClient
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <PublicDashboard client={client} configurationError={null} />
    </MemoryRouter>,
  )
}

describe('public dashboard', () => {
  beforeEach(() => {
    const storage = new Map<string, string>()
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => { storage.set(key, value) },
        removeItem: (key: string) => { storage.delete(key) },
        clear: () => storage.clear(),
        key: (index: number) => [...storage.keys()][index] ?? null,
        get length() { return storage.size },
      },
    })
    window.localStorage.removeItem(PUBLIC_THEME_STORAGE_KEY)
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
  })

  afterEach(() => {
    cleanup()
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(window, 'localStorage', originalLocalStorageDescriptor)
    } else {
      Reflect.deleteProperty(window, 'localStorage')
    }
    if (originalOnlineDescriptor) {
      Object.defineProperty(window.navigator, 'onLine', originalOnlineDescriptor)
    } else {
      Reflect.deleteProperty(window.navigator, 'onLine')
    }
  })

  it('displays pending public wagers while keeping all management and private-note controls hidden', async () => {
    renderPublic()

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Bet history' })).toBeTruthy(), { timeout: 3000 })
    expect(screen.getByText('Public · Read only')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Admin Login' })).toBeTruthy()
    expect(screen.getByText('pending', { exact: true })).toBeTruthy()
    expect(screen.getAllByText('Jalen Brunson over 25.5 points').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /edit wager/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull()
    expect(screen.queryByText(/private admin note/i)).toBeNull()
    expect(screen.queryByRole('link', { name: /add wager/i })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
  })

  it('saves visitor theme preferences locally without cloud preference operations', async () => {
    renderPublic('/history')

    const themeButton = await screen.findByRole('button', { name: 'Switch to dark theme' }, { timeout: 3000 })
    await act(async () => fireEvent.click(themeButton))

    await waitFor(() => expect(document.querySelector('.public-shell')?.getAttribute('data-theme')).toBe('dark'))
    expect(window.localStorage.getItem(PUBLIC_THEME_STORAGE_KEY)).toBe('dark')
  })
})
