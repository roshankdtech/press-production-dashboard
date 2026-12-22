import type { DailyRecord } from '../types/records'

/** Working days in the month, used for "needed for the remaining days". Set to 22 to match the design. */
export const WORKING_DAYS = 22

/** Monthly daily values of one press before the report date, in date order. */
export function barsFor(
  series: DailyRecord[],
  press: string,
  date: string,
): { date: string; day: number; value: number }[] {
  return series
    .filter((r) => r.press === press && r.speed !== null && r.date <= date)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((r) => ({ date: r.date, day: Number(r.date.slice(8, 10)), value: r.speed as number }))
}

/** Month to date against the monthly goal (予算). */
export function monthToDate(series: DailyRecord[], press: string, date: string, goal: number | null) {
  const bars = barsFor(series, press, date)
  const total = bars.reduce((sum, b) => sum + b.value, 0)
  const days = bars.length
  const budgetToDate = goal !== null && days > 0 ? goal * days : null
  const remaining = WORKING_DAYS - days
  const needed = goal !== null && remaining > 0 ? (goal * WORKING_DAYS - total) / remaining : null
  return {
    total,
    days,
    percent: budgetToDate ? (total / budgetToDate) * 100 : null,
    needed,
    remaining,
  }
}
