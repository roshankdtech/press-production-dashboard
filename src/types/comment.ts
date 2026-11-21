import type { Judgment } from './config'
import type { OverallJudgment } from '../logic/judgment'

/** What a comment is about: one metric, or the whole press. */
export type CommentTarget = 'speed' | 'loss' | 'overall'

/**
 * Figures sent to the API for one metric.
 * These are the only fields that leave the browser (requirements 6.2, 9 Security).
 */
export interface MetricFigure {
  metric: 'speed' | 'loss'
  today: number
  average: number
  differencePercent: number
  judgment: Judgment
}

/** The exact JSON object sent to Claude for one comment. */
export interface CommentPayload {
  press: string
  date: string
  target: CommentTarget
  /** True when the data is interim (requirements 4.2). */
  interim: boolean
  figures: MetricFigure[]
  /** Only present for target "overall". */
  overallJudgment?: OverallJudgment
}

/** Comment text as shown on the card. */
export interface CommentText {
  /** Main comment, about 30 characters. */
  short: string
  /** Optional supplement, at most one more sentence. */
  supplement: string
}

/** Result of asking for one comment. */
export type CommentOutcome =
  | { source: 'ai'; text: CommentText }
  | { source: 'fallback'; text: CommentText | null; reason: string }
