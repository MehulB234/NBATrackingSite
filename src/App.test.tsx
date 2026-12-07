import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { APP_DATA_STORAGE_KEY, saveAppData } from './data/appData'
import { createMemoryStorage } from './test/memoryStorage'
import { DEFAULT_PLAYER_ALIASES } from './data/playerAliases'

describe('dashboard application', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: createMemoryStorage(),
    })
  })

  it('loads historical analytics and persists the initialized dataset without duplication', async () => {
    const { unmount } = render(<App />)

    expect(screen.getByRole('heading', { name: 'Your season at a glance' })).toBeTruthy()
    expect(screen.getByText('146 wagers · all classifications')).toBeTruthy()
    expect(screen.getByText('89–52')).toBeTruthy()

    await waitFor(() => {
      const saved = window.localStorage.getItem(APP_DATA_STORAGE_KEY)
      expect(saved).not.toBeNull()
      if (saved === null) throw new Error('Expected the historical dataset to be persisted.')
      expect(JSON.parse(saved).bets).toHaveLength(146)
    })

    unmount()
    render(<App />)
    expect(screen.getByText('146 wagers · all classifications')).toBeTruthy()
    expect(JSON.parse(window.localStorage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').bets).toHaveLength(146)
  })

  it('saves the selected theme and restores it on the next application load', async () => {
    const { unmount } = render(<App />)
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Color theme' }), { target: { value: 'dark' } })

    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').theme).toBe('dark')
    })

    unmount()
    render(<App />)
    expect(document.querySelector('.app-shell')?.getAttribute('data-theme')).toBe('dark')
  })

  it('creates, settles by editing, preserves the wager ID, deletes, and persists the change', async () => {
    saveAppData(window.localStorage, [], DEFAULT_PLAYER_ALIASES)
    render(<App />)

    fireEvent.click(screen.getByRole('link', { name: 'Add Bets' }))
    fireEvent.change(screen.getByLabelText('Original pick description'), { target: { value: 'Test player over 10.5 points' } })
    fireEvent.change(screen.getByLabelText(/Original player name/), { target: { value: 'Test player' } })
    fireEvent.change(screen.getByLabelText('American odds'), { target: { value: '-110' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: /Stake/ }), { target: { value: '0.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save wager' }))

    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').bets).toHaveLength(1))
    fireEvent.click(screen.getByRole('link', { name: /Bet History/ }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search wagers' }), { target: { value: 'Test player' } })
    const editButton = screen.getByRole('button', { name: /Edit wager/ })
    const editLabel = editButton.getAttribute('aria-label')
    fireEvent.click(editButton)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Result'), { target: { value: 'win' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(screen.getAllByText('Win').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: editLabel ?? '' }).length).toBeGreaterThan(0)
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').bets[0].result).toBe('win'))

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(screen.getAllByRole('button', { name: /Delete wager/ })[0])
    await waitFor(() => expect(screen.getByText('No wagers in your history')).toBeTruthy())
    expect(JSON.parse(window.localStorage.getItem(APP_DATA_STORAGE_KEY) ?? '{}').bets).toEqual([])
    vi.restoreAllMocks()
  })
})
