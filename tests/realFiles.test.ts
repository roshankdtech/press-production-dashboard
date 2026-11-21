import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import config from '../public/config.json'
import type { AppConfig } from '../src/types/config'
import { parseFile } from '../src/logic/importFile'

/**
 * Checks the parsers against the real export files.
 * Runs only when REAL_DATA_DIR is set to the folder holding:
 *   "Monthly data.csv" and "Daily data.CSV"
 * The data itself is not copied into the repository.
 */
const dir = process.env.REAL_DATA_DIR
const run = dir ? describe : describe.skip
const cfg = config as AppConfig

function fileFrom(name: string): File {
  const bytes = readFileSync(join(dir ?? '', name))
  return new File([bytes], name)
}

run('real export files', () => {
  const options = { pressMapping: cfg.pressMapping, dailyDate: '2026-11-20' }

  it('reads the monthly sheet into daily values per press', async () => {
    const result = await parseFile(fileFrom('Monthly data.csv'), options)
    expect(result.errors).toEqual([])

    const byKey = new Map(result.records.map((r) => [`${r.press}|${r.date}`, r]))
    // Day 2 of November 2026, from the "運転速度" and "ロス(%)" rows of each section.
    expect(byKey.get('1号機|2026-11-02')?.speed).toBe(110)
    expect(byKey.get('1号機|2026-11-02')?.lossRatePercent).toBe(1.38)
    expect(byKey.get('2号機|2026-11-02')?.speed).toBe(207)
    expect(byKey.get('2号機|2026-11-02')?.lossRatePercent).toBe(1.48)
    // コルゲート uses the 操業速度 row.
    expect(byKey.get('コルゲート|2026-11-02')?.speed).toBe(206)
    expect(byKey.get('コルゲート|2026-11-02')?.lossRatePercent).toBe(2.78)
    // Operating time (運転時間(分)) exists only in the コルゲート section.
    expect(byKey.get('コルゲート|2026-11-02')?.operatingMinutes).toBe(614)
    expect(byKey.get('2号機|2026-11-02')?.operatingMinutes ?? null).toBeNull()

    const presses = new Set(result.records.map((r) => r.press))
    expect([...presses].sort()).toEqual(['1号機', '2号機', 'エボル', 'コルゲート'])
    console.log(`monthly: ${result.records.length} press-days`)
  })

  it('reads the daily file for the mapped presses only', async () => {
    const result = await parseFile(fileFrom('Daily data.CSV'), options)
    expect(result.errors).toEqual([])
    expect(result.records.map((r) => r.press).sort()).toEqual(['2号機', 'エボル'])

    const press2 = result.records.find((r) => r.press === '2号機')
    expect(press2).toMatchObject({
      date: '2026-11-20',
      speed: 168.9,
      lossRatePercent: 1.3,
      productionCount: 41832,
      // 工数 "10:59" read as minutes (assumed meaning, to be confirmed).
      operatingMinutes: 659,
    })
    const evol = result.records.find((r) => r.press === 'エボル')
    expect(evol).toMatchObject({ speed: 255.5, lossRatePercent: 1.1, productionCount: 95801 })
  })
})
