import { useState, type FormEvent } from 'react'
import { Activity, Eye, EyeOff, LockKeyhole, LogIn } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/authContext'

export function LoginPage() {
  const { adminAuthorization, adminAuthorizationError, signIn, error: authError, session, sessionExpired } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await signIn(email.trim(), password)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign-in failed. Check your credentials and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand"><span><Activity size={21} /></span><strong>Mehul 26/27 NBA Tracker</strong></div>
        <div className="auth-heading">
          <span className="eyebrow">Exclusive administrator access</span>
          <h1>Administrator sign in</h1>
          <p>Public analytics remain available without an account.</p>
        </div>
        {sessionExpired && <div className="auth-notice" role="status">Your session expired. Sign in again to continue.</div>}
        {session && (adminAuthorization === 'checking' || adminAuthorization === 'unknown') && <div className="auth-notice" role="status">Verifying administrator privileges for Mehul 26/27 NBA Tracker.</div>}
        {session && adminAuthorization === 'denied' && <div className="auth-error" role="alert">This account is authenticated but is not authorized to administer Mehul 26/27 NBA Tracker.</div>}
        {session && adminAuthorization === 'error' && <div className="auth-error" role="alert">Administrator authorization could not be confirmed: {adminAuthorizationError ?? 'Please try again later.'}</div>}
        {(error || authError) && <div className="auth-error" role="alert">{error || authError}</div>}
        {!session && <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label className="form-field">
            <span>Email address</span>
            <input autoComplete="username" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="form-field">
            <span>Password</span>
            <div className="auth-password-field">
              <LockKeyhole size={16} aria-hidden="true" />
              <input autoComplete="current-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(event) => setPassword(event.target.value)} />
              <button type="button" className="auth-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          <button type="submit" className="button button--primary auth-submit" disabled={busy}>
            <LogIn size={16} /> {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="auth-private-note">No public registration is available.</p>
        </form>}
        {session && adminAuthorization === 'denied' && <Link className="button button--secondary auth-public-link" to="/">Return to public dashboard</Link>}
      </section>
    </main>
  )
}
