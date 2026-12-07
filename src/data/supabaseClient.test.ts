import { describe, expect, it } from 'vitest'
import { createSupabaseClient, SupabaseConfigurationError } from './supabaseClient'

describe('Supabase client configuration', () => {
  it('requires the project URL and publishable key', () => {
    expect(() => createSupabaseClient({})).toThrow(SupabaseConfigurationError)
    expect(() => createSupabaseClient({ VITE_SUPABASE_URL: 'https://project.supabase.co' }))
      .toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/)
    expect(() => createSupabaseClient({ VITE_SUPABASE_PUBLISHABLE_KEY: 'public-test-key' }))
      .toThrow(/VITE_SUPABASE_URL/)
  })

  it('creates a persistent client from public frontend configuration', () => {
    const client = createSupabaseClient({
      VITE_SUPABASE_URL: 'https://project.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'public-test-key',
    })

    expect(client.auth).toBeDefined()
  })
})
