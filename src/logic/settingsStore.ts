/**
 * API settings (WP5).
 * The key lives in memory by default. It is stored in localStorage only when the user
 * ticks "remember on this device" (WP5.3). It is never written to config.json.
 */

export interface ApiSettings {
  apiKey: string
  model: string
  remember: boolean
}

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const STORAGE_KEY = 'press-comment-poc.api-settings'

/** localStorage, or null when the browser blocks access to it. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Returns remembered settings, or null when none are stored or they can't be read. */
export function loadStoredSettings(storage: KeyValueStorage | null = browserStorage()): ApiSettings | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { apiKey?: unknown; model?: unknown }
    if (typeof parsed.apiKey !== 'string') return null
    return {
      apiKey: parsed.apiKey,
      model: typeof parsed.model === 'string' ? parsed.model : '',
      remember: true,
    }
  } catch {
    return null
  }
}

/** Saves the key and model. Does nothing if storage is unavailable. */
export function saveStoredSettings(settings: ApiSettings, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ apiKey: settings.apiKey, model: settings.model }))
  } catch {
    // Storage full or blocked: the key stays in memory only.
  }
}

/** Removes any remembered settings. */
export function clearStoredSettings(storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear if storage is blocked.
  }
}

/** Short status shown on screen (WP5.5). Never includes the key. */
export function modeLabel(settings: Pick<ApiSettings, 'apiKey' | 'model'>): string {
  return settings.apiKey.trim() ? `AI comments on (${settings.model})` : 'Fixed phrases (no key)'
}
