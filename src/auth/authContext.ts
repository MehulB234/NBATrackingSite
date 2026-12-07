import { createContext, useContext } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error'
export type AdminAuthorizationStatus = 'unknown' | 'checking' | 'authorized' | 'denied' | 'error'

export interface AuthContextValue {
  client: SupabaseClient | null
  session: Session | null
  status: AuthStatus
  adminAuthorization: AdminAuthorizationStatus
  adminAuthorizationError: string | null
  error: string | null
  sessionExpired: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  retry: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
