import { lazy, Suspense } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/authContext'

const AuthenticatedDashboard = lazy(() => import('./components/AuthenticatedDashboard').then(({ AuthenticatedDashboard: Component }) => ({ default: Component })))
const LoginPage = lazy(() => import('./pages/LoginPage').then(({ LoginPage: Component }) => ({ default: Component })))

function AuthenticationLoading() {
  return <main className="cloud-gate" role="status"><div className="cloud-spinner" /><h1>Loading Courtside IQ</h1><p>Preparing your secure workspace.</p></main>
}

export function AuthenticationGate() {
  const { client, error, retry, session, signOut, status, sessionExpired } = useAuth()

  if (status === 'loading') {
    return <main className="cloud-gate" role="status"><div className="cloud-spinner" /><h1>Securing your workspace</h1><p>Checking your private Courtside IQ session.</p></main>
  }

  if (status === 'error') {
    return (
      <main className="cloud-gate">
        <span className="eyebrow">Authentication unavailable</span>
        <h1>Courtside IQ could not connect</h1>
        <p role="alert">{error}</p>
        <button type="button" className="button button--primary" onClick={retry}>Retry connection</button>
      </main>
    )
  }

  if (!session || !client) {
    return <Suspense fallback={<AuthenticationLoading />}><LoginPage key={sessionExpired ? 'expired' : 'login'} /></Suspense>
  }

  return (
    <Suspense fallback={<AuthenticationLoading />}>
      <AuthenticatedDashboard
        key={session.user.id}
        session={session}
        client={client}
        onSignOut={() => {
          void signOut().catch((caught: unknown) => {
            window.alert(caught instanceof Error ? `Could not sign out: ${caught.message}` : 'Could not sign out. Please try again.')
          })
        }}
      />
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
