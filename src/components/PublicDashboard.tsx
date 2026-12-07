import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ThemePreference } from '../data/appData'
import { createPublicBetRepository, type PublicBetRepository } from '../data/publicBetRepository'
import type { PublicBet } from '../types/publicBet'
import { loadPublicTheme, savePublicTheme } from '../utils/publicPreferences'
import { PublicDashboardLayout } from './PublicDashboardLayout'

const OverviewPage = lazy(() => import('../pages/OverviewPage').then(({ OverviewPage: Component }) => ({ default: Component })))
const BetHistoryPage = lazy(() => import('../pages/BetHistoryPage').then(({ BetHistoryPage: Component }) => ({ default: Component })))
const MarketAnalyticsPage = lazy(() => import('../pages/MarketAnalyticsPage').then(({ MarketAnalyticsPage: Component }) => ({ default: Component })))
const PlayerAnalyticsPage = lazy(() => import('../pages/PlayerAnalyticsPage').then(({ PlayerAnalyticsPage: Component }) => ({ default: Component })))
const TimingAnalyticsPage = lazy(() => import('../pages/TimingAnalyticsPage').then(({ TimingAnalyticsPage: Component }) => ({ default: Component })))
const CollaborationAnalyticsPage = lazy(() => import('../pages/CollaborationAnalyticsPage').then(({ CollaborationAnalyticsPage: Component }) => ({ default: Component })))
const CalendarPage = lazy(() => import('../pages/CalendarPage').then(({ CalendarPage: Component }) => ({ default: Component })))

export type PublicReadStatus = 'loading' | 'refreshing' | 'loaded' | 'offline' | 'error'

function PublicLoading() {
  return <main className="cloud-gate" role="status"><div className="cloud-spinner" /><h1>Loading public dashboard</h1><p>Retrieving the approved public wager feed.</p></main>
}

export interface PublicDashboardProps {
  client: SupabaseClient | null
  configurationError: string | null
}

export function PublicDashboard({ client, configurationError }: PublicDashboardProps) {
  const [bets, setBets] = useState<PublicBet[]>([])
  const [theme, setTheme] = useState<ThemePreference>(() => loadPublicTheme(window.localStorage))
  const [status, setStatus] = useState<PublicReadStatus>('loading')
  const [error, setError] = useState<string | null>(configurationError)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const requestSequence = useRef(0)
  const repository = useMemo<PublicBetRepository | null>(
    () => client ? createPublicBetRepository(client) : null,
    [client],
  )

  const refresh = useCallback(async () => {
    const sequence = ++requestSequence.current
    if (!repository) {
      setError(configurationError ?? 'Supabase public data is not configured.')
      setStatus('error')
      return
    }
    if (!navigator.onLine) {
      setError('You are offline. Reconnect and refresh to load current public wagers.')
      setStatus('offline')
      return
    }
    try {
      const loaded = await repository.loadPublicBets()
      if (sequence !== requestSequence.current) return
      setBets(loaded)
      setUpdatedAt(new Date().toISOString())
      setError(null)
      setStatus('loaded')
    } catch (caught) {
      if (sequence !== requestSequence.current) return
      setError(caught instanceof Error ? caught.message : 'Public wager data could not be loaded.')
      setStatus('error')
    }
  }, [configurationError, repository])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return refresh()
    })
    return () => {
      active = false
      requestSequence.current += 1
    }
  }, [refresh])

  useEffect(() => {
    const onOnline = () => { void refresh() }
    const onOffline = () => {
      requestSequence.current += 1
      setError('Network unavailable. Displayed public wagers may be out of date.')
      setStatus('offline')
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [refresh])

  const refreshManually = useCallback(() => {
    setStatus('refreshing')
    void refresh()
  }, [refresh])

  function changeTheme(nextTheme: ThemePreference) {
    setTheme(nextTheme)
    try {
      savePublicTheme(window.localStorage, nextTheme)
    } catch {
      setError('Theme changed for this visit but could not be saved to this browser.')
    }
  }

  const publicBets = bets
  const content = (
    <PublicDashboardLayout
      bets={publicBets}
      theme={theme}
      status={status}
      error={error}
      updatedAt={updatedAt}
      onRefresh={refreshManually}
      onThemeChange={changeTheme}
    />
  )

  return (
    <Suspense fallback={<PublicLoading />}>
      <Routes>
        <Route element={content}>
          <Route index element={<OverviewPage />} />
          <Route path="history" element={<BetHistoryPage />} />
          <Route path="markets" element={<MarketAnalyticsPage />} />
          <Route path="players" element={<PlayerAnalyticsPage />} />
          <Route path="timing" element={<TimingAnalyticsPage />} />
          <Route path="collaboration" element={<CollaborationAnalyticsPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
