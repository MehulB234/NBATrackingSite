import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('dashboard application', () => {
  it('renders the empty overview without inventing bet statistics', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Your season, at a glance.' })).toBeTruthy()
    expect(screen.getByText('Waiting for your first wager')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'No performance data yet' })).toBeTruthy()
  })
})
