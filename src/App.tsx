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
import type { NewBet } from './types/bet'
import type { BackupData } from './utils/dataManagement'
import { calculateSeasonSummary } from './utils/analytics'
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
    addPlayerAliases([{ alias, canonicalName }])
  }

  function addPlayerAliases(mappings: Array<{ alias: string; canonicalName: string }>) {
    const cleanMappings = mappings
      .map(({ alias, canonicalName }) => ({ alias: alias.trim(), canonicalName: canonicalName.trim() }))
      .filter(({ alias, canonicalName }) => alias && canonicalName)
    if (!cleanMappings.length) return
    const nextAliases: Record<string, string> = { ...playerAliases }
    for (const { alias, canonicalName } of cleanMappings) {
      for (const existing of Object.keys(nextAliases)) {
        if (normalizeAliasKey(existing) === normalizeAliasKey(alias)) delete nextAliases[existing]
      }
      nextAliases[alias] = canonicalName
    }
    setPlayerAliases(nextAliases)
    setBets((current) => current.map((bet) => (
      bet.market !== 'PARLAY' && bet.originalPlayerName
        ? cleanMappings.reduce((updated, mapping) => (
          normalizeAliasKey(updated.originalPlayerName ?? '') === normalizeAliasKey(mapping.alias)
            ? { ...updated, canonicalPlayerName: mapping.canonicalName }
            : updated
        ), bet)
        : bet
    )))
  }

  function addBet(bet: Bet) {
    setBets((current) => [bet, ...current])
  }

  function addBets(newBets: Bet[]) {
    setBets((current) => {
      const next = [...newBets, ...current]
      calculateSeasonSummary(next)
      return next
    })
  }

  function updateBet(id: string, wager: NewBet) {
    setBets((current) => {
      const next = current.map((bet) => bet.id === id ? { ...wager, id } : bet)
      if (!next.some((bet) => bet.id === id)) throw new Error(`Cannot update missing wager ${id}.`)
      calculateSeasonSummary(next)
      return next
    })
  }

  function deleteBets(ids: readonly string[]) {
    const toDelete = new Set(ids)
    setBets((current) => current.filter((bet) => !toDelete.has(bet.id)))
  }

  function restoreData(data: BackupData) {
    calculateSeasonSummary(data.bets)
    setBets(data.bets)
    setPlayerAliases(data.playerAliases)
    setTheme(data.theme)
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
            onAddBets={addBets}
            onUpdateBet={updateBet}
            onDeleteBets={deleteBets}
            onRestoreData={restoreData}
            onAddPlayerAlias={addPlayerAlias}
            onAddPlayerAliases={addPlayerAliases}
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
