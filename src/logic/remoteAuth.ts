import type { Role } from './role'
import { LOGIN_EMAIL_DOMAIN, supabase } from './supabase'

export type SignInResult =
  | { ok: true; role: Role }
  | { ok: false; reason: 'wrongCredentials' | 'noProfile' | 'server' }

/** Signs in with the login ID and password, then reads the role from the database. */
export async function signIn(loginId: string, password: string): Promise<SignInResult> {
  const email = `${loginId.trim()}@${LOGIN_EMAIL_DOMAIN}`
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { ok: false, reason: error.status === 400 || error.status === 401 ? 'wrongCredentials' : 'server' }
  }
  if (!data.user) return { ok: false, reason: 'server' }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle()
  if (profileError) {
    await supabase.auth.signOut()
    return { ok: false, reason: 'server' }
  }
  if (!profile || (profile.role !== 'admin' && profile.role !== 'user')) {
    await supabase.auth.signOut()
    return { ok: false, reason: 'noProfile' }
  }
  return { ok: true, role: profile.role as Role }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}

/** The signed-in user's ID, or null when there is no session. */
export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}
