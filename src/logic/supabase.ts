import { createClient } from '@supabase/supabase-js'

/**
 * Supabase project "Press-production-compare" (Tokyo). These values are public: access is
 * controlled by row-level security in the database, not by hiding this key.
 */
const SUPABASE_URL = 'https://xeqqetmncqhiutqoprcb.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_qDORElhnH2zWoGx9Y_s_wA_dOtxBc0M'

/** Sign-in IDs (admin, user) are mapped to these internal addresses. They never receive mail. */
export const LOGIN_EMAIL_DOMAIN = 'press.local'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    // Keep the login per tab, like the role was before.
    storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
    persistSession: true,
    autoRefreshToken: true,
  },
})
