/**
 * Who is using the page. There is no ID or password yet: the login page only records
 * the choice for this browser session. This is not security; anyone can pick Admin.
 */
export type Role = 'admin' | 'user'

const KEY = 'press.role'

export function readRole(): Role | null {
  try {
    const value = sessionStorage.getItem(KEY)
    return value === 'admin' || value === 'user' ? value : null
  } catch {
    return null
  }
}

export function saveRole(role: Role | null): void {
  try {
    if (role) sessionStorage.setItem(KEY, role)
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage can be blocked; the choice then lasts only until the page reloads.
  }
}
