import type { DailyRecord } from '../types/records'

/**
 * Dummy data for the display until real files are available (WP2 is waiting for Q2).
 * - normal:  history for earlier days, plus today's rows for every press.
 * - waiting: history only; today's rows are not yet available.
 * - closure: history only; the day is a closure day (set by the caller).
 */
export type DemoScenario = 'normal' | 'waiting' | 'closure'

export const DEMO_PRESSES = ['P1'] as const

/** Today's demo values per press. P1: speed good, loss good. */
const TODAY_VALUES: Record<string, { speed: number; loss: number }> = {
  P1: { speed: 108, loss: 3.5 },
}

/** Deterministic small variation so the history is not flat. */
function variation(day: number, pressIndex: number): number {
  return Math.sin(day * 1.7 + pressIndex * 2.3) * 0.02
}

export function makeDemoRecords(date: string, scenario: DemoScenario): DailyRecord[] {
  const [yearMonth, dayText] = [date.slice(0, 7), date.slice(8, 10)]
  const today = Number(dayText)

  const records: DailyRecord[] = []

  for (let day = 1; day < today; day++) {
    const dateText = `${yearMonth}-${String(day).padStart(2, '0')}`
    DEMO_PRESSES.forEach((press, index) => {
      records.push({
        date: dateText,
        press,
        speed: 100 * (1 + variation(day, index)),
        lossRatePercent: 5 * (1 + variation(day + 3, index)),
        productionCount: 1000,
      })
    })
  }

  if (scenario === 'normal') {
    for (const press of DEMO_PRESSES) {
      const values = TODAY_VALUES[press]
      records.push({
        date,
        press,
        speed: values.speed,
        lossRatePercent: values.loss,
        productionCount: 1000,
      })
    }
  }

  return records
}
