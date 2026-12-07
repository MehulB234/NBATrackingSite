import { useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { DashboardLayout } from './components/DashboardLayout'
import { AddBetsPage } from './pages/AddBetsPage'
import { BetHistoryPage } from './pages/BetHistoryPage'
import { CalendarPage } from './pages/CalendarPage'
import { MarketAnalyticsPage } from './pages/MarketAnalyticsPage'
import { OverviewPage } from './pages/OverviewPage'
import { PlayerAnalyticsPage } from './pages/PlayerAnalyticsPage'
import { SettingsPage } from './pages/SettingsPage'
import type { Bet } from './types/bet'

export default function App() {
  const [bets, setBets] = useState<Bet[]>([])

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<DashboardLayout bets={bets} onAddBet={(bet) => setBets((current) => [bet, ...current])} />}>
          <Route index element={<OverviewPage />} />
          <Route path="history" element={<BetHistoryPage />} />
          <Route path="markets" element={<MarketAnalyticsPage />} />
          <Route path="players" element={<PlayerAnalyticsPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="add" element={<AddBetsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
