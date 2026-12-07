import { useState } from 'react'
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  CircleHelp,
  ClipboardList,
  Command,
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

interface DashboardLayoutProps {
  bets: Bet[]
  onAddBet: (bet: Bet) => void
}

interface NavigationItem {
  label: string
  to: string
  icon: LucideIcon
}

const navigation: NavigationItem[] = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Bet history', to: '/history', icon: ClipboardList },
  { label: 'Market analytics', to: '/markets', icon: ChartNoAxesCombined },
  { label: 'Player analytics', to: '/players', icon: Users },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays },
]

export interface DashboardContext {
  bets: Bet[]
  onAddBet: (bet: NewBet) => void
}

const pageTitles: Record<string, string> = {
  '/': 'Overview',
  '/history': 'Bet history',
  '/markets': 'Market analytics',
  '/players': 'Player analytics',
  '/calendar': 'Calendar',
  '/add': 'Add bets',
  '/settings': 'Settings',
}

export function DashboardLayout({ bets, onAddBet }: DashboardLayoutProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const title = pageTitles[location.pathname] ?? 'Overview'

  function addBet(bet: NewBet) {
    onAddBet({ ...bet, id: crypto.randomUUID() })
  }

  return (
    <div className={`app-shell${collapsed ? ' app-shell--collapsed' : ''}`}>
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
          <span className="brand__name">courtside<span>IQ</span></span>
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
              {label === 'Bet history' && bets.length > 0 && (
                <span className="nav-link__count">{bets.length}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="nav-section-label nav-section-label--second">Manage</div>
        <nav className="primary-nav" aria-label="Bet management">
          <NavLink
            to="/add"
            className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title={collapsed ? 'Add bets' : undefined}
          >
            <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Add bets</span>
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
          <div className="sidebar-help">
            <CircleHelp size={17} aria-hidden="true" />
            <span>Help center</span>
          </div>
          <div className="sidebar-profile">
            <div className="avatar">ME</div>
            <div className="sidebar-profile__details">
              <strong>My workspace</strong>
              <span>Personal account</span>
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
            <div className="live-status"><span /> Data ready</div>
            <div className="topbar-divider" />
            <button type="button" className="topbar-avatar" aria-label="Account menu">ME</button>
          </div>
        </header>
        <div className="page-content">
          <Outlet context={{ bets, onAddBet: addBet } satisfies DashboardContext} />
        </div>
        <footer className="app-footer">
          <span>Courtside IQ <span className="footer-dot">·</span> NBA 2026–27</span>
          <span>Analytics built for your game.</span>
        </footer>
      </main>
    </div>
  )
}
