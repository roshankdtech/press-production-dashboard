import type { AppConfig } from '../types/config'
import type { CommentOutcome, CommentPayload, CommentText } from '../types/comment'
import { CommentCache } from './commentCache'
import { validateCommentText } from './commentCheck'
import { fallbackText } from './fallback'
import { assertMinimalPayload } from './payload'
import { buildUserMessage, SYSTEM_PROMPT } from './prompt'

export const CLAUDE_MESSAGES_URL = 'https://api.anthropic.com/v1/messages'
export const ANTHROPIC_VERSION = '2023-06-01'

export interface CommentRequestOptions {
  /** Entered by the user in the settings panel. Never stored in config.json. */
  apiKey: string
  model: string
  cfg: AppConfig
  cache?: CommentCache
  /** Injected for tests. Defaults to the browser's fetch. */
  fetchImpl?: typeof fetch
  /** Receives log messages (WP4.5). The API key is never included. */
  onLog?: (message: string) => void
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Pulls the first text block out of a Messages API response. */
function extractText(data: unknown): string {
  const content = (data as { content?: Array<{ type?: string; text?: string }> }).content
  const block = content?.find((item) => item.type === 'text' && typeof item.text === 'string')
  if (!block?.text) {
    throw new Error('response has no text block')
  }
  return block.text
}

/** Parses the model's JSON reply. Strips a code fence if the model added one. */
export function parseCommentJson(raw: string): CommentText {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const parsed = JSON.parse(cleaned) as { short?: unknown; supplement?: unknown }
  if (typeof parsed.short !== 'string') {
    throw new Error('output has no short comment')
  }
  return {
    short: parsed.short.trim(),
    supplement: typeof parsed.supplement === 'string' ? parsed.supplement.trim() : '',
  }
}

/** Headers for a Messages API request. Shared by comment requests and the connection test. */
export function claudeHeaders(apiKey: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': ANTHROPIC_VERSION,
    // Required for direct browser calls. Acceptable only for the test (see architecture.md).
    'anthropic-dangerous-direct-browser-access': 'true',
  }
}

/** One request to the API, with timeout and output validation. Throws on any failure. */
async function callOnce(payload: CommentPayload, options: CommentRequestOptions): Promise<CommentText> {
  const { apiKey, model, cfg } = options
  const fetchImpl = options.fetchImpl ?? fetch

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), cfg.api.timeoutMs)

  try {
    const response = await fetchImpl(CLAUDE_MESSAGES_URL, {
      method: 'POST',
      headers: claudeHeaders(apiKey),
      body: JSON.stringify({
        model,
        max_tokens: 300,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildUserMessage(payload) }],
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const text = parseCommentJson(extractText(await response.json()))
    const reason = validateCommentText(text, payload, cfg)
    if (reason !== null) {
      throw new Error(`invalid output: ${reason}`)
    }
    return text
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Gets the comment for one payload (WP4.3 to 4.5).
 * - No key: fallback phrase, no request.
 * - Cached: returned without a request.
 * - Otherwise: up to 1 + maxRetries attempts, spaced by retryDelayMs, then fallback.
 */
export async function getComment(
  payload: CommentPayload,
  options: CommentRequestOptions,
): Promise<CommentOutcome> {
  assertMinimalPayload(payload)
  const { cfg, cache, onLog } = options
  const apiKey = options.apiKey.trim()

  const fallback = (reason: string): CommentOutcome => {
    const phrase = fallbackText(payload, cfg)
    return {
      source: 'fallback',
      text: phrase === null ? null : { short: phrase, supplement: '' },
      reason,
    }
  }

  const log = (message: string) => {
    // Defensive: make sure the key can never reach the log, even inside an error message.
    if (onLog) onLog(apiKey ? message.split(apiKey).join('[redacted]') : message)
  }

  if (apiKey === '') {
    return fallback('no_api_key')
  }

  const cached = cache?.get(payload)
  if (cached) {
    return { source: 'ai', text: cached }
  }

  const totalAttempts = cfg.api.maxRetries + 1
  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    try {
      const text = await callOnce(payload, options)
      cache?.set(payload, text)
      return { source: 'ai', text }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      log(`Comment request ${payload.press}/${payload.target} attempt ${attempt} failed: ${reason}`)
      if (attempt < totalAttempts) {
        await sleep(cfg.api.retryDelayMs)
      }
    }
  }

  log(`Comment request ${payload.press}/${payload.target} failed; fallback phrase used`)
  return fallback('api_failed')
}
