import type { AppConfig } from '../types/config'
import type { DailyRecord } from '../types/records'

/** Metrics that are judged against the monthly average. */
export type MetricKey = 'speed' | 'lossRatePercent'

export interface Baseline {
  /** Simple daily average of valid values, or null when there are none. */
  average: number | null
  /** Number of valid days used for the average. */
  days: number
}

/** True when a value can be used in judgment (see config.validation). */
export function isValidValue(
  metric: MetricKey,
  value: number | null,
  cfg: AppConfig,
): value is number {
  if (value === null || !Number.isFinite(value)) return false
  if (metric === 'speed') {
    return value > cfg.validation.excludeSpeedAtOrBelow
  }
  return value >= 0 && value <= cfg.validation.maxLossRatePercent
}

/**
 * Current month's average for one press and metric.
 * Uses the 1st of the month through `today` (the report date), taken from the monthly sheet.
 * Later rows are excluded.
 */
export function calculateBaseline(
  records: DailyRecord[],
  press: string,
  today: string,
  metric: MetricKey,
  cfg: AppConfig,
): Baseline {
  const month = today.slice(0, 7)

  const values: number[] = []
  for (const record of records) {
    if (record.press !== press) continue
    if (record.date.slice(0, 7) !== month) continue
    if (record.date > today) continue

    const value = record[metric]
    if (isValidValue(metric, value, cfg)) {
      values.push(value)
    }
  }

  if (values.length === 0) {
    return { average: null, days: 0 }
  }

  const sum = values.reduce((total, value) => total + value, 0)
  return { average: sum / values.length, days: values.length }
}
