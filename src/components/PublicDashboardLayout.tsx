import { useState } from 'react'
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  Clock3,
  ClipboardList,
  Handshake,
  LayoutDashboard,
  LogIn,
  Menu,
  Moon,
  Sun,
  Users,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Bet } from '../types/bet'
import type { ThemePreference } from '../data/appData'
import type { PlayerAliasMap } from '../data/playerAliases'
import type { DashboardPageContext } from './DashboardLayout'
import type { PublicReadStatus } from './PublicDashboard'

const publicNavigation = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Bet History', to: '/history', icon: ClipboardList },
  { label: 'Market Analytics', to: '/markets', icon: ChartNoAxesCombined },
  { label: 'Player Analytics', to: '/players', icon: Users },
  { label: 'Timing Analytics', to: '/timing', icon: Clock3 },
  { label: 'Collaboration Analytics', to: '/collaboration', icon: Handshake },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays },
]

const publicPageTitles: Record<string, string> = {
  '/': 'Overview',
  '/history': 'Bet History',
  '/markets': 'Market Analytics',
  '/players': 'Player Analytics',
  '/timing': 'Timing Analytics',
  '/collaboration': 'Collaboration Analytics',
  '/calendar': 'Calendar',
}
const publicAliases: PlayerAliasMap = {}

export interface PublicDashboardLayoutProps {
  bets: Bet[]
  theme: ThemePreference
  status: PublicReadStatus
  error: string | null
  updatedAt: string | null
  onRefresh: () => void
  onThemeChange: (theme: ThemePreference) => void
}

function PublicLoadError({ message, onRefresh }: { message: string; onRefresh: () => void }) {
  return (
    <section className="panel public-load-error" role="alert">
      <span className="eyebrow">Public data unavailable</span>
      <h1>Wager data could not be loaded</h1>
      <p>{message}</p>
      <button type="button" className="button button--primary" onClick={onRefresh}>Retry public data</button>
    </section>
  )
}

function PublicLoadingState() {
  return <section className="panel public-load-error" role="status"><div className="cloud-spinner" /><h2>Loading public wagers</h2><p>Fetching the approved wager feed.</p></section>
}

export function PublicDashboardLayout({
  bets,
  theme,
  status,
  error,
  updatedAt,
  onRefresh,
  onThemeChange,
}: PublicDashboardLayoutProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const title = publicPageTitles[location.pathname] ?? 'Overview'
  const pageContext: DashboardPageContext = {
    bets,
    playerAliases: publicAliases,
    theme,
    isAdmin: false,
  }
  const statusLabel = status === 'loading' ? 'Loading public data'
    : status === 'refreshing' ? 'Refreshing'
      : status === 'offline' ? 'Offline'
        : status === 'error' ? 'Data unavailable'
          : 'Public data'

  return (
    <div className={`app-shell public-shell${collapsed ? ' app-shell--collapsed' : ''}`} data-theme={theme}>
      {mobileOpen && <button type="button" className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar${mobileOpen ? ' sidebar--open' : ''}`}>
        <div className="brand">
          <div className="brand__mark"><Activity size={19} strokeWidth={2.2} /></div>
          <span className="brand__name">Mehul 26/27 NBA Tracker</span>
          <button type="button" className="icon-button sidebar__close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>
        <div className="season-select"><span className="season-select__dot" /><span>2026–27 Season</span><span className="season-select__tag">NBA</span></div>
        <div className="nav-section-label">Public analytics</div>
        <nav className="primary-nav" aria-label="Public dashboard navigation">
          {publicNavigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`} onClick={() => setMobileOpen(false)} title={collapsed ? label : undefined}>
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
              {label === 'Bet History' && bets.length > 0 && <span className="nav-link__count">{bets.length}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__bottom public-sidebar-bottom">
          <div className="public-readonly-label"><span className="public-readonly-dot" /> Public · Read only</div>
          <Link className="public-admin-login" to="/login" onClick={() => setMobileOpen(false)} title={collapsed ? 'Admin Login' : undefined}>
            <LogIn size={16} aria-hidden="true" /><span>Admin Login</span>
          </Link>
          <div className="sidebar-profile">
            <div className="avatar">M</div>
            <div className="sidebar-profile__details"><strong>Mehul 26/27 NBA Tracker</strong><span>Public dashboard</span></div>
          </div>
        </div>
        <button type="button" className="collapse-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed((value) => !value)}><ChevronLeft size={16} /></button>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar__left">
            <button type="button" className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
            <div className="breadcrumbs"><span className="breadcrumbs__brand">Mehul 26/27 NBA Tracker</span><span className="breadcrumbs__slash">/</span><strong>{title}</strong></div>
          </div>
          <div className="topbar__right">
            <span className="topbar-season">NBA 2026–27</span>
            <span className={`public-data-status public-data-status--${status}`} role="status">{statusLabel}</span>
            <button type="button" className="topbar-action" onClick={onRefresh} disabled={status === 'loading' || status === 'refreshing'} aria-label="Refresh public wager data">Refresh</button>
            <button type="button" className="topbar-action public-theme-toggle" onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </header>
        {error && status !== 'error' && <div className="storage-warning" role="alert">{error}</div>}
        <div className="page-content">
          {!bets.length && (status === 'loading' || status === 'refreshing')
            ? <PublicLoadingState />
            : !bets.length && (status === 'error' || status === 'offline')
              ? <PublicLoadError message={error ?? 'Public data is currently unavailable.'} onRefresh={onRefresh} />
              : <Outlet context={pageContext} />}
        </div>
        <footer className="app-footer">
          <span>Mehul 26/27 NBA Tracker <span className="footer-dot">·</span> NBA 2026–27</span>
          <span>{updatedAt ? `Public data updated ${new Date(updatedAt).toLocaleTimeString()}` : 'Public read-only analytics'}</span>
        </footer>
      </main>
    </div>
  )
}
