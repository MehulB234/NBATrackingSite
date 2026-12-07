import { useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { DashboardLayout } from './components/DashboardLayout'
import { AddBetsPage } from './pages/AddBetsPage'
import { BetHistoryPage } from './pages/BetHistoryPage'
import { CalendarPage } from './pages/CalendarPage'
import { CollaborationAnalyticsPage } from './pages/CollaborationAnalyticsPage'
import { MarketAnalyticsPage } from './pages/MarketAnalyticsPage'
import { OverviewPage } from './pages/OverviewPage'
import { PlayerAnalyticsPage } from './pages/PlayerAnalyticsPage'
import { SettingsPage } from './pages/SettingsPage'
import { TimingAnalyticsPage } from './pages/TimingAnalyticsPage'
import { DEFAULT_PLAYER_ALIASES, normalizeAliasKey } from './data/playerAliases'
import type { PlayerAliasMap } from './data/playerAliases'
import type { Bet } from './types/bet'

export default function App() {
  const [bets, setBets] = useState<Bet[]>([])
  const [playerAliases, setPlayerAliases] = useState<PlayerAliasMap>(DEFAULT_PLAYER_ALIASES)

  function addPlayerAlias(alias: string, canonicalName: string) {
    const cleanAlias = alias.trim()
    const cleanCanonicalName = canonicalName.trim()
    if (!cleanAlias || !cleanCanonicalName) return

    const nextAliases = {
      ...Object.fromEntries(
        Object.entries(playerAliases).filter(([existing]) => normalizeAliasKey(existing) !== normalizeAliasKey(cleanAlias)),
      ),
      [cleanAlias]: cleanCanonicalName,
    }
    setPlayerAliases(nextAliases)
    setBets((current) => current.map((bet) => (
      bet.market !== 'PARLAY' &&
      bet.originalPlayerName &&
      normalizeAliasKey(bet.originalPlayerName) === normalizeAliasKey(cleanAlias)
        ? { ...bet, canonicalPlayerName: cleanCanonicalName }
        : bet
    )))
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={
          <DashboardLayout
            bets={bets}
            playerAliases={playerAliases}
            onAddBet={(bet) => setBets((current) => [bet, ...current])}
            onAddPlayerAlias={addPlayerAlias}
          />
        }>
          <Route index element={<OverviewPage />} />
          <Route path="history" element={<BetHistoryPage />} />
          <Route path="markets" element={<MarketAnalyticsPage />} />
          <Route path="players" element={<PlayerAnalyticsPage />} />
          <Route path="timing" element={<TimingAnalyticsPage />} />
          <Route path="collaboration" element={<CollaborationAnalyticsPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="add" element={<AddBetsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
