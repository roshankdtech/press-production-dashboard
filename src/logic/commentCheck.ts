import type { AppConfig } from '../types/config'
import type { CommentPayload, CommentText } from '../types/comment'

/** Set of number strings the comment may contain, taken from the payload's figures. */
export function allowedNumberStrings(payload: CommentPayload): Set<string> {
  const allowed = new Set<string>()
  for (const figure of payload.figures) {
    for (const value of [figure.today, figure.average, figure.differencePercent]) {
      const abs = Math.abs(value)
      allowed.add(abs.toFixed(1))
      allowed.add(String(Math.round(abs)))
      allowed.add(String(abs))
    }
  }
  return allowed
}

/**
 * Checks AI output against the rules (WP4.2 and 6.3).
 * Returns a reason string when invalid, or null when acceptable.
 */
export function validateCommentText(
  text: CommentText,
  payload: CommentPayload,
  cfg: AppConfig,
): string | null {
  if (text.short.trim() === '') return 'empty_short_comment'

  if (Array.from(text.short).length > cfg.commentStyle.maxShortCommentCharacters) {
    return 'short_comment_too_long'
  }

  const allowed = allowedNumberStrings(payload)
  const combined = `${text.short} ${text.supplement}`
  const numbers = combined.match(/\d+(?:\.\d+)?/g) ?? []
  for (const number of numbers) {
    if (!allowed.has(number)) {
      return `new_number_in_output:${number}`
    }
  }

  return null
}
