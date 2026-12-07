import { useEffect, useState, useSyncExternalStore } from 'react'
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
import { normalizeAliasKey } from './data/playerAliases'
import type { PlayerAliasMap } from './data/playerAliases'
import type { Bet } from './types/bet'
import {
  getPersistenceError,
  loadBrowserAppData,
  reportPersistenceError,
  saveAppData,
  subscribeToPersistenceError,
} from './data/appData'
import type { ThemePreference } from './data/appData'

export default function App() {
  const [initialData] = useState(loadBrowserAppData)
  const [bets, setBets] = useState<Bet[]>(initialData.bets)
  const [playerAliases, setPlayerAliases] = useState<PlayerAliasMap>(initialData.playerAliases)
  const [theme, setTheme] = useState<ThemePreference>(initialData.theme)
  const persistenceError = useSyncExternalStore(
    subscribeToPersistenceError,
    getPersistenceError,
    getPersistenceError,
  )

  useEffect(() => {
    if (!initialData.persistenceEnabled) {
      reportPersistenceError(initialData.persistenceError)
      return
    }
    try {
      saveAppData(window.localStorage, bets, playerAliases, theme)
      reportPersistenceError(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'An unknown browser storage error occurred.'
      reportPersistenceError(`Could not save your changes: ${message}. Changes remain available for this session.`)
    }
  }, [bets, initialData.persistenceEnabled, initialData.persistenceError, playerAliases, theme])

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

  function addBet(bet: Bet) {
    setBets((current) => [bet, ...current])
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={
          <DashboardLayout
            bets={bets}
            playerAliases={playerAliases}
            theme={theme}
            onThemeChange={setTheme}
            persistenceError={persistenceError}
            onAddBet={addBet}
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
