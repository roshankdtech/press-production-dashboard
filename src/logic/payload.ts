import type { CommentPayload, MetricFigure } from '../types/comment'
import type { MetricResult, PressJudgment } from './judgment'

/** The only keys allowed in a payload sent to the API (WP4.6). */
export const ALLOWED_PAYLOAD_KEYS = [
  'press',
  'date',
  'target',
  'interim',
  'figures',
  'overallJudgment',
] as const

/** The only keys allowed in each figure (WP4.6). */
export const ALLOWED_FIGURE_KEYS = [
  'metric',
  'today',
  'average',
  'differencePercent',
  'judgment',
] as const

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/** Converts one metric result into a figure, or null when it can't be sent. */
function toFigure(result: MetricResult): MetricFigure | null {
  if (result.judgment === 'data_under_review') return null
  if (result.today === null || result.average === null || result.diffPercent === null) {
    return null
  }
  return {
    metric: result.metric === 'speed' ? 'speed' : 'loss',
    today: round1(result.today),
    average: round1(result.average),
    differencePercent: round1(result.diffPercent),
    judgment: result.judgment,
  }
}

/**
 * Builds the payloads to request for one press on one day (WP4.1).
 * One payload per target: speed, loss, and overall (overall only when both metrics are valid).
 * Targets whose data is under review are skipped, so no comment is requested for them.
 */
export function buildCommentPayloads(judgment: PressJudgment, interim: boolean): CommentPayload[] {
  const speed = toFigure(judgment.speed)
  const loss = toFigure(judgment.loss)
  const base = { press: judgment.press, date: judgment.date, interim }

  const payloads: CommentPayload[] = []
  if (speed) {
    payloads.push({ ...base, target: 'speed', figures: [speed] })
  }
  if (loss) {
    payloads.push({ ...base, target: 'loss', figures: [loss] })
  }
  if (speed && loss) {
    payloads.push({
      ...base,
      target: 'overall',
      figures: [speed, loss],
      overallJudgment: judgment.overall,
    })
  }
  return payloads
}

/**
 * Throws if a payload contains any key outside the whitelist (WP4.6).
 * Called right before every API request.
 */
export function assertMinimalPayload(payload: CommentPayload): void {
  const allowed = new Set<string>(ALLOWED_PAYLOAD_KEYS)
  for (const key of Object.keys(payload)) {
    if (!allowed.has(key)) {
      throw new Error(`Payload key not allowed: ${key}`)
    }
  }
  const allowedFigure = new Set<string>(ALLOWED_FIGURE_KEYS)
  for (const figure of payload.figures) {
    for (const key of Object.keys(figure)) {
      if (!allowedFigure.has(key)) {
        throw new Error(`Figure key not allowed: ${key}`)
      }
    }
  }
}
