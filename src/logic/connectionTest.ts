import { CLAUDE_MESSAGES_URL, claudeHeaders } from './commentClient'

export interface ConnectionResult {
  ok: boolean
  /** Message for the user. Never contains the key. */
  message: string
}

/**
 * Sends one minimal request to check the key and model (WP5.6).
 * Nothing is stored. Errors are reported without the key.
 */
export async function testConnection(
  apiKey: string,
  model: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<ConnectionResult> {
  const key = apiKey.trim()
  if (key === '') {
    return { ok: false, message: 'Enter an API key first.' }
  }

  try {
    const response = await fetchImpl(CLAUDE_MESSAGES_URL, {
      method: 'POST',
      headers: claudeHeaders(key),
      body: JSON.stringify({
        model,
        max_tokens: 5,
        messages: [{ role: 'user', content: 'Reply with OK.' }],
      }),
    })

    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: `The key was rejected (HTTP ${response.status}). Check the key.` }
    }
    if (!response.ok) {
      return { ok: false, message: `Request failed (HTTP ${response.status}).` }
    }
    return { ok: true, message: 'Connected. The key and model work.' }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      message: `Could not reach the API: ${reason.split(key).join('[redacted]')}`,
    }
  }
}
