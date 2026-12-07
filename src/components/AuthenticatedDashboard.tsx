import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { normalizeAliasKey, resolvePlayerAlias } from '../data/playerAliases'
import type { PlayerAliasMap } from '../data/playerAliases'
import type { Bet, NewBet } from '../types/bet'
import type { BackupData } from '../utils/dataManagement'
import { migrateWorkspace } from '../data/migration'
import { createSupabaseRepository, type BackupRestoreSnapshot, type CloudWorkspace } from '../data/supabaseRepository'
import { DashboardLayout as DashboardShell } from './DashboardLayout'
import type { SyncStatus } from './DashboardLayout'

const AddBetsPage = lazy(() => import('../pages/AddBetsPage').then(({ AddBetsPage: Component }) => ({ default: Component })))
const BetHistoryPage = lazy(() => import('../pages/BetHistoryPage').then(({ BetHistoryPage: Component }) => ({ default: Component })))
const CalendarPage = lazy(() => import('../pages/CalendarPage').then(({ CalendarPage: Component }) => ({ default: Component })))
const CollaborationAnalyticsPage = lazy(() => import('../pages/CollaborationAnalyticsPage').then(({ CollaborationAnalyticsPage: Component }) => ({ default: Component })))
const MarketAnalyticsPage = lazy(() => import('../pages/MarketAnalyticsPage').then(({ MarketAnalyticsPage: Component }) => ({ default: Component })))
const MigrationPage = lazy(() => import('../pages/MigrationPage').then(({ MigrationPage: Component }) => ({ default: Component })))
const OverviewPage = lazy(() => import('../pages/OverviewPage').then(({ OverviewPage: Component }) => ({ default: Component })))
const PlayerAnalyticsPage = lazy(() => import('../pages/PlayerAnalyticsPage').then(({ PlayerAnalyticsPage: Component }) => ({ default: Component })))
const SettingsPage = lazy(() => import('../pages/SettingsPage').then(({ SettingsPage: Component }) => ({ default: Component })))
const TimingAnalyticsPage = lazy(() => import('../pages/TimingAnalyticsPage').then(({ TimingAnalyticsPage: Component }) => ({ default: Component })))

function CloudLoading() {
  return <main className="cloud-gate" role="status"><div className="cloud-spinner" /><h1>Loading your private workspace</h1><p>Verifying your account and synchronizing cloud data.</p></main>
}

function CloudFailure({
  message,
  status,
  onRetry,
  onSignOut,
}: {
  message: string
  status: SyncStatus
  onRetry: () => void
  onSignOut: () => void
}) {
  return (
    <main className="cloud-gate">
      <div className="migration-icon">!</div>
      <span className="eyebrow">{status === 'offline' ? 'Offline' : 'Cloud sync failed'}</span>
      <h1>Your data was not synchronized</h1>
      <p role="alert">{message}</p>
      <div className="button-row"><button type="button" className="button button--primary" onClick={onRetry}>Retry</button><button type="button" className="button button--secondary" onClick={onSignOut}>Sign out</button></div>
    </main>
  )
}

function applyAliasChanges(
  bets: readonly Bet[],
  aliases: PlayerAliasMap,
  mappings: Array<{ alias: string; canonicalName: string }>,
): Array<{ id: string; wager: NewBet; expectedUpdatedAt: string }> {
  const clean = mappings
    .map(({ alias, canonicalName }) => ({ alias: alias.trim(), canonicalName: canonicalName.trim() }))
    .filter(({ alias, canonicalName }) => alias && canonicalName)
  return bets.flatMap((bet) => {
    if (bet.market === 'PARLAY' || !bet.originalPlayerName) return []
    const mapping = clean.find(({ alias }) => normalizeAliasKey(alias) === normalizeAliasKey(bet.originalPlayerName ?? ''))
    const canonicalPlayerName = resolvePlayerAlias(bet.originalPlayerName, aliases)
    if (!mapping || !canonicalPlayerName || bet.canonicalPlayerName === canonicalPlayerName) return []
    if (!bet.updatedAt) throw new Error(`Wager ${bet.id} has no cloud version. Refresh before updating aliases.`)
    return [{
      id: bet.id,
      expectedUpdatedAt: bet.updatedAt,
      wager: {
        date: bet.date,
        originalPlayerName: bet.originalPlayerName,
        canonicalPlayerName,
        originalPick: bet.originalPick,
        market: bet.market,
        direction: bet.direction,
        line: bet.line,
        oddsAmerican: bet.oddsAmerican,
        stakeUnits: bet.stakeUnits,
        result: bet.result,
        classification: bet.classification,
        isDejuicerParlay: bet.isDejuicerParlay,
        isHookLoss: bet.isHookLoss,
        overnight: bet.overnight,
        collaborators: [...bet.collaborators],
        ...(bet.sportsbook ? { sportsbook: bet.sportsbook } : {}),
        ...(bet.notes ? { notes: bet.notes } : {}),
      },
    }]
  })
}

export function AuthenticatedDashboard({
  session,
  client,
  onSignOut,
}: {
  session: Session
  client: SupabaseClient
  onSignOut: () => void
}) {
  const userId = session.user.id
  const repository = useMemo(() => createSupabaseRepository(client), [client])
  const [workspace, setWorkspace] = useState<CloudWorkspace | null>(null)
  const [loadError, setLoadError] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saving')
  const [syncError, setSyncError] = useState<string | null>(null)
  const loadSequence = useRef(0)

  const refreshCloud = useCallback(async () => {
    const sequence = ++loadSequence.current
    const request = navigator.onLine
      ? repository.loadWorkspace(userId)
      : Promise.reject(new Error('You are offline. Reconnect to load the latest cloud data.'))
    return request.then((loaded) => {
      if (sequence !== loadSequence.current) return
      setWorkspace(loaded)
      setLoadError('')
      setSyncStatus('synced')
      setSyncError(null)
    }).catch((caught: unknown) => {
      if (sequence !== loadSequence.current) return
      const message = caught instanceof Error ? caught.message : 'Cloud data could not be loaded.'
      setLoadError(message)
      setSyncError(message)
      setSyncStatus(navigator.onLine ? 'sync_failed' : 'offline')
    })
  }, [repository, userId])

  useEffect(() => {
    void refreshCloud()
  }, [refreshCloud])

  useEffect(() => {
    const onOnline = () => {
      setSyncStatus('saving')
      setSyncError(null)
      void refreshCloud()
    }
    const onOffline = () => {
      setSyncStatus('offline')
      setSyncError('Network unavailable. Cloud changes cannot be saved until you reconnect.')
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && workspace?.migrationCompleted) {
        setSyncStatus('saving')
        setSyncError(null)
        void refreshCloud()
      }
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refreshCloud, workspace?.migrationCompleted])

  const refreshWithStatus = useCallback(async () => {
    setSyncStatus('saving')
    setSyncError(null)
    await refreshCloud()
  }, [refreshCloud])

  const performCloudChange = useCallback(async (operation: () => Promise<void>) => {
    if (!workspace?.migrationCompleted) throw new Error('Complete the secure data migration before editing cloud records.')
    if (!navigator.onLine) {
      const error = new Error('You are offline. The change was not saved; reconnect and retry.')
      setSyncStatus('offline')
      setSyncError(error.message)
      throw error
    }
    setSyncStatus('saving')
    setSyncError(null)
    try {
      await operation()
      const sequence = ++loadSequence.current
      const updated = await repository.loadWorkspace(userId)
      if (sequence === loadSequence.current) {
        setWorkspace(updated)
        setSyncStatus('synced')
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Cloud synchronization failed. The change was not confirmed.'
      setSyncError(message)
      setSyncStatus(navigator.onLine ? 'sync_failed' : 'offline')
      try {
        const sequence = ++loadSequence.current
        const refreshed = await repository.loadWorkspace(userId)
        if (sequence === loadSequence.current) setWorkspace(refreshed)
      } catch {
        // Keep the last confirmed state visible; the sync error remains explicit.
      }
      throw caught
    }
  }, [repository, userId, workspace?.migrationCompleted])

  const migrate = useCallback(async (data: BackupData) => {
    setSyncStatus('saving')
    setSyncError(null)
    const completed = await migrateWorkspace(repository, userId, data)
    setWorkspace(completed)
    setLoadError('')
    setSyncStatus('synced')
  }, [repository, userId])

  if (!workspace && !loadError) return <CloudLoading />
  if (!workspace && loadError) {
    return <CloudFailure message={loadError} status={syncStatus} onRetry={() => void refreshWithStatus()} onSignOut={onSignOut} />
  }
  if (!workspace) return <CloudLoading />
  if (!workspace.migrationCompleted) {
    return <Suspense fallback={<CloudLoading />}><MigrationPageWithHandler workspace={workspace} onMigrate={migrate} onSignOut={onSignOut} /></Suspense>
  }

  const addBet = (bet: Bet) => performCloudChange(() => repository.insertBets(userId, [bet]))
  const addBets = (bets: Bet[]) => performCloudChange(() => repository.insertBets(userId, bets))
  const updateBet = (id: string, wager: NewBet, expectedUpdatedAt: string) =>
    performCloudChange(() => repository.updateBet(userId, id, wager, expectedUpdatedAt))
  const deleteBets = (wagers: Parameters<typeof repository.deleteBets>[1]) =>
    performCloudChange(() => repository.deleteBets(userId, wagers))
  const restoreData = (
    data: BackupData,
    mode: 'merge' | 'replace',
    skipDuplicates: boolean,
    expectedSnapshot: BackupRestoreSnapshot,
  ) => performCloudChange(() => repository.restoreBackup(userId, data, mode, skipDuplicates, expectedSnapshot))
  const saveAliases = (mappings: Array<{ alias: string; canonicalName: string }>) =>
    performCloudChange(async () => {
      const nextAliases: Record<string, string> = { ...workspace.playerAliases }
      for (const { alias, canonicalName } of mappings) {
        for (const existing of Object.keys(nextAliases)) {
          if (normalizeAliasKey(existing) === normalizeAliasKey(alias)) delete nextAliases[existing]
        }
        nextAliases[alias.trim()] = canonicalName.trim()
      }
      const wagerUpdates = applyAliasChanges(workspace.bets, nextAliases, mappings)
      await repository.savePlayerAliases(userId, nextAliases, false, workspace.playerAliases)
      for (const update of wagerUpdates) {
        await repository.updateBet(userId, update.id, update.wager, update.expectedUpdatedAt)
      }
    })
  const changeTheme = (theme: CloudWorkspace['theme']) => {
    void performCloudChange(() => repository.saveTheme(userId, theme, workspace.preferenceUpdatedAt)).catch(() => undefined)
  }

  return (
    <Routes>
      <Route element={
        <DashboardShell
          bets={workspace.bets}
          playerAliases={workspace.playerAliases}
          theme={workspace.theme}
          preferenceUpdatedAt={workspace.preferenceUpdatedAt}
          syncStatus={syncStatus}
          syncError={syncError}
          onRefresh={refreshWithStatus}
          onSignOut={onSignOut}
          onThemeChange={changeTheme}
          onAddBet={addBet}
          onAddBets={addBets}
          onUpdateBet={updateBet}
          onDeleteBets={deleteBets}
          onRestoreData={restoreData}
          onAddPlayerAlias={(alias, canonicalName) => saveAliases([{ alias, canonicalName }])}
          onAddPlayerAliases={saveAliases}
        />
      }>
        <Route index element={<Suspense fallback={<CloudLoading />}><OverviewPage /></Suspense>} />
        <Route path="history" element={<Suspense fallback={<CloudLoading />}><BetHistoryPage /></Suspense>} />
        <Route path="markets" element={<Suspense fallback={<CloudLoading />}><MarketAnalyticsPage /></Suspense>} />
        <Route path="players" element={<Suspense fallback={<CloudLoading />}><PlayerAnalyticsPage /></Suspense>} />
        <Route path="timing" element={<Suspense fallback={<CloudLoading />}><TimingAnalyticsPage /></Suspense>} />
        <Route path="collaboration" element={<Suspense fallback={<CloudLoading />}><CollaborationAnalyticsPage /></Suspense>} />
        <Route path="calendar" element={<Suspense fallback={<CloudLoading />}><CalendarPage /></Suspense>} />
        <Route path="add" element={<Suspense fallback={<CloudLoading />}><AddBetsPage /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<CloudLoading />}><SettingsPage /></Suspense>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function MigrationPageWithHandler({
  workspace,
  onMigrate,
  onSignOut,
}: {
  workspace: CloudWorkspace
  onMigrate: (data: BackupData) => Promise<void>
  onSignOut: () => void
}) {
  return <MigrationPage cloudWorkspace={workspace} onMigrate={onMigrate} onSignOut={onSignOut} />
}
