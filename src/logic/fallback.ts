import type { AppConfig } from '../types/config'
import type { CommentPayload } from '../types/comment'

export type PhraseKey = keyof AppConfig['fallbackPhrases']

/**
 * Picks the pre-written phrase for a payload (WP4.3).
 * Returns null when the requirements define no phrase for that judgment
 * (speed on par is covered; loss on par and overall on par are not, see open question Q10).
 */
export function phraseKeyFor(payload: CommentPayload): PhraseKey | null {
  if (payload.target === 'overall') {
    if (payload.overallJudgment === 'good') return 'overall_good'
    if (payload.overallJudgment === 'attention_present') return 'overall_attention_present'
    return null
  }

  const figure = payload.figures[0]
  if (!figure) return null

  if (payload.target === 'speed') {
    if (figure.judgment === 'good') return 'speed_good'
    if (figure.judgment === 'on_par') return 'speed_on_par'
    if (figure.judgment === 'needs_attention' || figure.judgment === 'to_be_checked') {
      return 'speed_needs_attention'
    }
    return null
  }

  // target === 'loss'
  if (figure.judgment === 'good') return 'loss_good'
  if (figure.judgment === 'needs_attention' || figure.judgment === 'to_be_checked') {
    return 'loss_needs_attention'
  }
  return null
}

/** Fallback phrase text for a payload, or null when none applies. */
export function fallbackText(payload: CommentPayload, cfg: AppConfig): string | null {
  const key = phraseKeyFor(payload)
  return key === null ? null : cfg.fallbackPhrases[key]
}
