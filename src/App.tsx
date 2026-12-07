import { lazy, Suspense, useCallback } from 'react'
import { BrowserRouter, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'

const AuthenticatedDashboard = lazy(() => import('./components/AuthenticatedDashboard').then(({ AuthenticatedDashboard: Component }) => ({ default: Component })))
const PublicDashboard = lazy(() => import('./components/PublicDashboard').then(({ PublicDashboard: Component }) => ({ default: Component })))
const LoginPage = lazy(() => import('./pages/LoginPage').then(({ LoginPage: Component }) => ({ default: Component })))

function AuthenticationLoading({ title = 'Loading Mehul 26/27 NBA Tracker' }: { title?: string }) {
  return <main className="cloud-gate" role="status"><div className="cloud-spinner" /><h1>{title}</h1><p>Preparing your requested view.</p></main>
}

export function AuthenticationGate() {
  const {
    adminAuthorization,
    adminAuthorizationError,
    client,
    error,
    retry,
    sessionExpired,
    session,
    signOut,
    status,
  } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const isLoginPage = location.pathname === '/login'
  const isAdministrativeRoute = ['/add', '/settings', '/migration'].includes(location.pathname)
  const signOutAndReturnPublic = useCallback(async () => {
    await signOut()
    navigate('/', { replace: true })
  }, [navigate, signOut])

  if (isLoginPage) {
    if (adminAuthorization === 'authorized') return <Navigate to="/" replace />
    return <Suspense fallback={<AuthenticationLoading />}><LoginPage key={sessionExpired ? 'expired' : 'login'} /></Suspense>
  }

  if (isAdministrativeRoute) {
    if (status === 'loading') return <AuthenticationLoading title="Restoring your secure session" />
    if (!session) return <Navigate to="/login" replace />
    if (adminAuthorization === 'checking' || adminAuthorization === 'unknown') {
      return <AuthenticationLoading title="Verifying administrator access" />
    }
    if (adminAuthorization !== 'authorized') return <Navigate to="/" replace />
  }

  if (session && client && status === 'authenticated' && adminAuthorization === 'authorized') {
    return (
      <Suspense fallback={<AuthenticationLoading title="Loading administrator workspace" />}>
        <AuthenticatedDashboard
          key={session.user.id}
          session={session}
          client={client}
          onSignOut={() => {
            void signOutAndReturnPublic().catch((caught: unknown) => {
              window.alert(caught instanceof Error ? `Could not sign out: ${caught.message}` : 'Could not sign out. Please try again.')
            })
          }}
        />
      </Suspense>
    )
  }

  if (status === 'error' && !client && isAdministrativeRoute) {
    return (
      <main className="cloud-gate">
        <span className="eyebrow">Administrator access unavailable</span>
        <h1>Mehul 26/27 NBA Tracker could not verify access</h1>
        <p role="alert">{error ?? 'Supabase is not configured.'}</p>
        <button type="button" className="button button--primary" onClick={retry}>Retry connection</button>
      </main>
    )
  }

  if (isAdministrativeRoute && adminAuthorization === 'error') {
    return (
      <main className="cloud-gate">
        <span className="eyebrow">Administrator access unavailable</span>
        <h1>Access could not be verified</h1>
        <p role="alert">{adminAuthorizationError ?? 'Administrator authorization could not be confirmed.'}</p>
        <button type="button" className="button button--secondary" onClick={() => navigate('/', { replace: true })}>Return to public dashboard</button>
      </main>
    )
  }

  return (
    <Suspense fallback={<AuthenticationLoading title="Loading public dashboard" />}>
      <PublicDashboard client={client} configurationError={error} />
    </Suspense>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AuthenticationGate />
      </BrowserRouter>
    </AuthProvider>
  )
}
