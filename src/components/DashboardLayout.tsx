import { useState } from 'react'
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  Clock3,
  ClipboardList,
  Command,
  Handshake,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Bet, NewBet } from '../types/bet'
import type { PlayerAliasMap } from '../data/playerAliases'
import type { ThemePreference } from '../data/appData'
import type { BackupData } from '../utils/dataManagement'
import type { BackupRestoreSnapshot, VersionedBetId } from '../data/supabaseRepository'

export type SyncStatus = 'synced' | 'saving' | 'offline' | 'sync_failed'

interface DashboardLayoutProps {
  bets: Bet[]
  playerAliases: PlayerAliasMap
  theme: ThemePreference
  preferenceUpdatedAt: string | null
  syncStatus: SyncStatus
  syncError: string | null
  onRefresh: () => Promise<void>
  onSignOut: () => void
  onThemeChange: (theme: ThemePreference) => void
  onAddBet: (bet: Bet) => Promise<void>
  onAddBets: (bets: Bet[]) => Promise<void>
  onUpdateBet: (id: string, wager: NewBet, expectedUpdatedAt: string) => Promise<void>
  onDeleteBets: (wagers: readonly VersionedBetId[]) => Promise<void>
  onRestoreData: (
    data: BackupData,
    mode: 'merge' | 'replace',
    skipDuplicates: boolean,
    expectedSnapshot: BackupRestoreSnapshot,
  ) => Promise<void>
  onAddPlayerAlias: (alias: string, canonicalName: string) => Promise<void>
  onAddPlayerAliases: (mappings: Array<{ alias: string; canonicalName: string }>) => Promise<void>
}

interface NavigationItem {
  label: string
  to: string
  icon: LucideIcon
}

const navigation: NavigationItem[] = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Bet History', to: '/history', icon: ClipboardList },
  { label: 'Market Analytics', to: '/markets', icon: ChartNoAxesCombined },
  { label: 'Player Analytics', to: '/players', icon: Users },
  { label: 'Timing Analytics', to: '/timing', icon: Clock3 },
  { label: 'Collaboration Analytics', to: '/collaboration', icon: Handshake },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays },
]

export interface DashboardPageContext {
  bets: Bet[]
  playerAliases: PlayerAliasMap
  theme: ThemePreference
  isAdmin: boolean
  onUpdateBet?: (id: string, wager: NewBet, expectedUpdatedAt: string) => Promise<void>
  onDeleteBets?: (wagers: readonly VersionedBetId[]) => Promise<void>
  onAddPlayerAliases?: (mappings: Array<{ alias: string; canonicalName: string }>) => Promise<void>
}

export interface DashboardContext extends DashboardPageContext {
  isAdmin: true
  onAddBet: (bet: NewBet) => Promise<void>
  onAddBets: (bets: NewBet[]) => Promise<void>
  onUpdateBet: (id: string, wager: NewBet, expectedUpdatedAt: string) => Promise<void>
  onDeleteBets: (wagers: readonly VersionedBetId[]) => Promise<void>
  onRestoreData: (
    data: BackupData,
    mode: 'merge' | 'replace',
    skipDuplicates: boolean,
    expectedSnapshot: BackupRestoreSnapshot,
  ) => Promise<void>
  preferenceUpdatedAt: string | null
  onThemeChange: (theme: ThemePreference) => void
  onAddPlayerAlias: (alias: string, canonicalName: string) => Promise<void>
  syncStatus: SyncStatus
  syncError: string | null
  onRefresh: () => Promise<void>
  onSignOut: () => void
}

const pageTitles: Record<string, string> = {
  '/': 'Overview',
  '/history': 'Bet History',
  '/markets': 'Market Analytics',
  '/players': 'Player Analytics',
  '/timing': 'Timing Analytics',
  '/collaboration': 'Collaboration Analytics',
  '/calendar': 'Calendar',
  '/add': 'Add Bets',
  '/settings': 'Settings',
}

export function DashboardLayout({
  bets,
  playerAliases,
  theme,
  preferenceUpdatedAt,
  syncStatus,
  syncError,
  onRefresh,
  onSignOut,
  onThemeChange,
  onAddBet,
  onAddBets,
  onUpdateBet,
  onDeleteBets,
  onRestoreData,
  onAddPlayerAlias,
  onAddPlayerAliases,
}: DashboardLayoutProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const title = pageTitles[location.pathname] ?? 'Overview'

  function addBet(bet: NewBet) {
    return onAddBet({ ...bet, id: crypto.randomUUID() })
  }

  function addBets(newBets: NewBet[]) {
    return onAddBets(newBets.map((bet) => ({ ...bet, id: crypto.randomUUID() })))
  }

  return (
    <div className={`app-shell${collapsed ? ' app-shell--collapsed' : ''}`} data-theme={theme}>
      {mobileOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside className={`sidebar${mobileOpen ? ' sidebar--open' : ''}`}>
        <div className="brand">
          <div className="brand__mark"><Activity size={19} strokeWidth={2.2} /></div>
          <span className="brand__name">Mehul 26/27 NBA Tracker</span>
          <button
            type="button"
            className="icon-button sidebar__close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="season-select">
          <span className="season-select__dot" />
          <span>2026–27 Season</span>
          <span className="season-select__tag">NBA</span>
        </div>

        <div className="nav-section-label">Workspace</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
              {label === 'Bet History' && bets.length > 0 && (
                <span className="nav-link__count">{bets.length}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="nav-section-label nav-section-label--second">Admin tools</div>
        <nav className="primary-nav" aria-label="Bet management">
          <NavLink
            to="/add"
            className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title={collapsed ? 'Add Bets' : undefined}
          >
            <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Add Bets</span>
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title={collapsed ? 'Settings' : undefined}
          >
            <Settings size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Settings</span>
          </NavLink>
        </nav>

        <div className="sidebar__bottom">
          <div className="sidebar-profile">
            <div className="avatar">AD</div>
            <div className="sidebar-profile__details">
              <strong>Administrator</strong>
              <span>Mehul 26/27 NBA Tracker workspace</span>
            </div>
            <Command className="profile-command" size={14} aria-hidden="true" />
          </div>
        </div>
        <button
          type="button"
          className="collapse-button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => setCollapsed((value) => !value)}
        >
          <ChevronLeft size={16} />
        </button>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumbs">
              <span>Dashboard</span><span className="breadcrumbs__slash">/</span><strong>{title}</strong>
            </div>
          </div>
          <div className="topbar__right">
            <span className="topbar-season">NBA 2026–27 · Admin</span>
            <div className={`cloud-sync cloud-sync--${syncStatus}`} role="status" title={syncError ?? undefined}>
              <span /> {syncStatus === 'sync_failed' ? 'Sync failed' : syncStatus === 'saving' ? 'Saving' : syncStatus === 'offline' ? 'Offline' : 'Synced'}
            </div>
            <button type="button" className="topbar-action" onClick={() => void onRefresh()} aria-label="Refresh cloud data">Refresh</button>
            <button type="button" className="topbar-action" onClick={onSignOut}>Sign out</button>
            <div className="topbar-divider" />
            <div className="topbar-avatar" aria-label="Mehul 26/27 NBA Tracker">M</div>
          </div>
        </header>
        {syncError && <div className="storage-warning" role="alert">{syncError}</div>}
        <div className="page-content">
          <Outlet context={{
            bets,
            onAddBet: addBet,
            onAddBets: addBets,
            onUpdateBet,
            onDeleteBets,
            onRestoreData,
            playerAliases,
            onAddPlayerAlias,
            onAddPlayerAliases,
            isAdmin: true,
            theme,
            preferenceUpdatedAt,
            onThemeChange,
            syncStatus,
            syncError,
            onRefresh,
            onSignOut,
          } satisfies DashboardContext} />
        </div>
        <footer className="app-footer">
          <span>Mehul 26/27 NBA Tracker <span className="footer-dot">·</span> NBA 2026–27</span>
          <span>Analytics built for your game.</span>
        </footer>
      </main>
    </div>
  )
}
