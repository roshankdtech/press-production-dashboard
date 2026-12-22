// One day's production result for one press, after import (WP2).
// Units are provisional until Q5 is answered.

export interface DailyRecord {
  /** Date in ISO format, YYYY-MM-DD. */
  date: string
  /** Press name or number. */
  press: string
  /** Output per unit of time (unit to be confirmed, Q5). */
  speed: number | null
  /** Loss rate in percent (definition to be confirmed, Q5). */
  lossRatePercent: number | null
  /** Quantity produced that day (sheets, pieces, etc.). Reference only. */
  productionCount: number | null
  /** Average speed in sheets/min, weighted by production count (daily file 平均速度). Null when not given. */
  sheetsPerMinute?: number | null
  /**
   * Operating time in minutes, when the file provides it. Reference display and comment material only.
   * Optional so older records and tests still type-check.
   */
  operatingMinutes?: number | null
}
