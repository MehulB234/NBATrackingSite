import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { DashboardPageContext } from '../components/DashboardLayout'
import { historicalBets } from '../data/historicalBets'
import { MarketAnalyticsPage } from './MarketAnalyticsPage'
import { OverviewPage } from './OverviewPage'

function PageContextOutlet({ bets }: { bets: DashboardPageContext['bets'] }) {
  const context = {
    bets,
    playerAliases: {},
    theme: 'light',
    isAdmin: false,
  } satisfies DashboardPageContext
  return <Outlet context={context} />
}

function renderAnalyticsPage(path: string, bets: DashboardPageContext['bets'] = historicalBets) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<PageContextOutlet bets={bets} />}>
          <Route index element={<OverviewPage />} />
          <Route path="markets" element={<MarketAnalyticsPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('shared analytics pages', () => {
  it('shows historical ladder and lotto classification records and win rates on Overview', () => {
    renderAnalyticsPage('/')

    const ladders = screen.getByRole('heading', { name: 'Ladders' }).closest('section')
    const lottos = screen.getByRole('heading', { name: 'Lottos' }).closest('section')

    expect(ladders?.textContent).toContain('0–2')
    expect(ladders?.textContent).toContain('2 wagers · 0.00% win rate')
    expect(ladders?.textContent).toContain('-0.35u · -100.00%')
    expect(ladders?.textContent).toContain('0.35u wagered')
    expect(lottos?.textContent).toContain('0–3')
    expect(lottos?.textContent).toContain('3 wagers · 0.00% win rate')
    expect(lottos?.textContent).toContain('-0.45u · -100.00%')
    expect(lottos?.textContent).toContain('0.45u wagered')
  })

  it('applies the selected date range to classification records', () => {
    const rangeBets = [
      { ...historicalBets[0], id: 'ladder-loss-in-range', date: '2026-12-01', classification: 'ladder' as const, result: 'loss' as const },
      { ...historicalBets[0], id: 'ladder-win-out-of-range', date: '2026-12-02', classification: 'ladder' as const, result: 'win' as const },
    ]
    renderAnalyticsPage('/', rangeBets)

    fireEvent.change(screen.getByLabelText('Date range'), { target: { value: 'custom' } })
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } })

    const ladders = screen.getByRole('heading', { name: 'Ladders' }).closest('section')
    expect(ladders?.textContent).toContain('0–1')
    expect(ladders?.textContent).toContain('1 wagers · 0.00% win rate')
  })

  it('renders unified over/under summary cards and removes the separate win-rate chart', async () => {
    renderAnalyticsPage('/markets')

    expect(await screen.findByRole('heading', { name: 'Over vs. under' })).toBeTruthy()
    expect(screen.getByText('Overs', { selector: '.category-card__header span' })).toBeTruthy()
    expect(screen.getByText('Unders', { selector: '.category-card__header span' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Direction win rate' })).toBeNull()
    expect(screen.getAllByText('official record').length).toBeGreaterThan(0)
  })
})
