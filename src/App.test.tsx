import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { APP_DATA_STORAGE_KEY } from './data/appData'
import { createMemoryStorage } from './test/memoryStorage'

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
})
