import type { AppConfig, Judgment } from '../types/config'
import type { DailyRecord } from '../types/records'
import { calculateBaseline, isValidValue, type MetricKey } from './average'

/** Overall label for one press, combining speed and loss. */
export type OverallJudgment = 'good' | 'on_par' | 'attention_present' | 'data_under_review'

export interface MetricResult {
  metric: MetricKey
  /** Today's value, or null when today's data is missing. */
  today: number | null
  /** Current month's average, or null when there are no valid past days. */
  average: number | null
  /** Number of valid past days behind the average. */
  days: number
  /** Relative difference from the average, in percent. Null when not computable. */
  diffPercent: number | null
  judgment: Judgment
}

export interface PressJudgment {
  press: string
  date: string
  /** False when no row exists for `date` for this press. */
  hasTodayData: boolean
  speed: MetricResult
  loss: MetricResult
  overall: OverallJudgment
  /** True when either metric has fewer valid days than the configured minimum. */
  cautious: boolean
  /** Today's speed in sheets/min, weighted by production count. Null when not given. */
  sheetsPerMinute?: number | null
}

/** Relative difference of today vs. average, in percent. Null when average is 0. */
export function percentDifference(today: number, average: number): number | null {
  if (average === 0) return null
  return ((today - average) / average) * 100
}

/** Speed: higher is better. Band of "on par" in the middle. */
export function judgeSpeed(diffPercent: number, cfg: AppConfig): Judgment {
  const { goodFromPercent, needsAttentionBelowPercent } = cfg.thresholds.speed
  if (diffPercent >= goodFromPercent) return 'good'
  if (diffPercent < needsAttentionBelowPercent) return 'needs_attention'
  return 'on_par'
}

/** Loss: lower is better. Above the "to be checked" line is shown in red. */
export function judgeLoss(diffPercent: number, cfg: AppConfig): Judgment {
  const { goodAtOrBelowPercent, needsAttentionAbovePercent, toBeCheckedAbovePercent } =
    cfg.thresholds.loss
  if (diffPercent > toBeCheckedAbovePercent) return 'to_be_checked'
  if (diffPercent > needsAttentionAbovePercent) return 'needs_attention'
  if (diffPercent <= goodAtOrBelowPercent) return 'good'
  return 'on_par'
}

function judgeMetric(
  metric: MetricKey,
  today: number | null,
  baseline: { average: number | null; days: number },
  cfg: AppConfig,
): MetricResult {
  const base = { metric, today, average: baseline.average, days: baseline.days }

  if (!isValidValue(metric, today, cfg) || baseline.average === null) {
    return { ...base, diffPercent: null, judgment: 'data_under_review' }
  }

  const diffPercent = percentDifference(today, baseline.average)
  if (diffPercent === null) {
    return { ...base, diffPercent: null, judgment: 'data_under_review' }
  }

  const judgment = metric === 'speed' ? judgeSpeed(diffPercent, cfg) : judgeLoss(diffPercent, cfg)
  return { ...base, diffPercent, judgment }
}

/**
 * Overall label from the two metric judgments.
 * - Ignores metrics that are under review.
 * - Any metric needing attention (including "to be checked") gives attention_present.
 * - Otherwise, any good metric gives good.
 * - Otherwise on_par.
 */
export function judgeOverall(speed: Judgment, loss: Judgment): OverallJudgment {
  const valid = [speed, loss].filter((j) => j !== 'data_under_review')
  if (valid.length === 0) return 'data_under_review'
  if (valid.some((j) => j === 'needs_attention' || j === 'to_be_checked')) {
    return 'attention_present'
  }
  if (valid.includes('good')) return 'good'
  return 'on_par'
}

/** Full judgment for one press on one date. */
export function judgePress(
  records: DailyRecord[],
  press: string,
  date: string,
  cfg: AppConfig,
  /** Monthly sheet rows for the average, including the report date. Without them, the average uses earlier days only. */
  monthly?: DailyRecord[],
): PressJudgment {
  const todayRecord = records.find((r) => r.press === press && r.date === date)

  const todaySpeed = todayRecord?.speed ?? null
  const todayLoss = todayRecord?.lossRatePercent ?? null

  const source = monthly ?? records.filter((r) => r.date < date)
  const speedBaseline = calculateBaseline(source, press, date, 'speed', cfg)
  const lossBaseline = calculateBaseline(source, press, date, 'lossRatePercent', cfg)

  const speed = judgeMetric('speed', todaySpeed, speedBaseline, cfg)
  const loss = judgeMetric('lossRatePercent', todayLoss, lossBaseline, cfg)

  const minDays = cfg.averaging.minDaysForConfidentComparison

  return {
    press,
    date,
    hasTodayData: todayRecord !== undefined,
    speed,
    loss,
    overall: judgeOverall(speed.judgment, loss.judgment),
    cautious: speed.days < minDays || loss.days < minDays,
    sheetsPerMinute: todayRecord?.sheetsPerMinute ?? null,
  }
}
