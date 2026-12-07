import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseClient } from '../data/supabaseClient'
import { AuthContext } from './authContext'
import type { AuthContextValue, AuthStatus } from './authContext'

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected authentication error occurred.'
}

export function AuthProvider({ children, client: injectedClient }: { children: ReactNode; client?: SupabaseClient }) {
  const [initialAuth] = useState(() => {
    try {
      return { client: injectedClient ?? getSupabaseClient(), error: null }
    } catch (caught) {
      return { client: injectedClient ?? null, error: messageFrom(caught) }
    }
  })
  const [client, setClient] = useState<SupabaseClient | null>(initialAuth.client)
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>(client ? 'loading' : 'error')
  const [error, setError] = useState<string | null>(initialAuth.error)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const signingOut = useRef(false)
  const hadSession = useRef(false)
  const authEventRevision = useRef(0)

  useEffect(() => {
    let active = true
    if (!client) return () => { active = false }
    const supabase = client

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      authEventRevision.current += 1
      if (hadSession.current && !nextSession && event === 'SIGNED_OUT' && !signingOut.current) {
        setSessionExpired(true)
      }
      if (nextSession) {
        hadSession.current = true
        setSessionExpired(false)
        setError(null)
        setStatus('authenticated')
      } else {
        hadSession.current = false
        setStatus('unauthenticated')
      }
      setSession(nextSession)
    })

    const revisionAtRequest = authEventRevision.current
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (revisionAtRequest !== authEventRevision.current) return
      if (sessionError) {
        setError(sessionError.message)
        setStatus('error')
        return
      }
      setSession(data.session)
      hadSession.current = Boolean(data.session)
      setStatus(data.session ? 'authenticated' : 'unauthenticated')
    }).catch((caught: unknown) => {
      if (!active) return
      if (revisionAtRequest !== authEventRevision.current) return
      setError(messageFrom(caught))
      setStatus('error')
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [client, retryCount])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!client) throw new Error('Authentication is not ready.')
    setError(null)
    const { error: signInError } = await client.auth.signInWithPassword({ email, password })
    if (signInError) {
      setError(signInError.message)
      throw signInError
    }
  }, [client])

  const signOut = useCallback(async () => {
    if (!client) return
    signingOut.current = true
    try {
      const { error: signOutError } = await client.auth.signOut()
      if (signOutError) throw signOutError
      setSession(null)
      setStatus('unauthenticated')
      setError(null)
    } catch (caught) {
      setError(messageFrom(caught))
      throw caught
    } finally {
      signingOut.current = false
    }
  }, [client])

  const retry = useCallback(() => {
    try {
      setClient(injectedClient ?? getSupabaseClient())
      setError(null)
      setStatus('loading')
    } catch (caught) {
      setError(messageFrom(caught))
      setStatus('error')
      return
    }
    setRetryCount((count) => count + 1)
  }, [injectedClient])

  const value = useMemo<AuthContextValue>(() => ({
    client,
    session,
    status,
    error: error ?? (status === 'error' ? 'Authentication could not be initialized.' : null),
    sessionExpired,
    signIn,
    signOut,
    retry,
  }), [client, error, retry, session, sessionExpired, signIn, signOut, status])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
