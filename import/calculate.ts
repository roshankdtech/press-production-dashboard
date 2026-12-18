/**
 * Task 3.6: the calculation part.
 *
 * Uses the same functions as the dashboard, so the results match the screen:
 * - the monthly average is taken up to the day before the report date,
 * - the judgments use the limits in public/config.json,
 * - the comments are the fixed phrases (no AI, no network call).
 */
import type { AppConfig } from '../src/types/config'
import type { DailyRecord } from '../src/types/records'
import { buildDashboard, type DashboardView } from '../src/logic/dashboard'
import { latestDate, mergeRecords } from '../src/logic/importFile'

export interface CalculationInput {
  monthly: DailyRecord[]
  daily: DailyRecord[]
  /** Used only when the daily report has no rows. */
  fallbackDate: string
}

/**
 * Calculates the dashboard view from the two reports.
 * The report date is the latest date in the daily report.
 * If the daily report has no rows, the report date is the fallback date, and the day is treated as a closure day.
 */
export async function calculate(input: CalculationInput, cfg: AppConfig): Promise<DashboardView> {
  const date = latestDate(input.daily) ?? input.fallbackDate
  const records = mergeRecords(input.monthly, input.daily)
  return buildDashboard(records, date, cfg, {
    closureDay: input.daily.length === 0,
    interim: false,
    apiKey: '',
    model: cfg.api.defaultModel,
  })
}
