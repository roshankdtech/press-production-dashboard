import type { PressMapping } from '../types/config'
import type { DailyRecord } from '../types/records'
import type { ImportResult, PressGoal } from './importFile'

/**
 * Real export layouts (WP2).
 * - Monthly sheet: one wide sheet. Each press has a section starting with its name in column A.
 *   Days run across the columns; the day numbers are on the row labelled "項目".
 *   Upper row of each metric = daily value. The lower row (cumulative) is ignored.
 * - Daily file: one row per process. Columns include 工程 (process name), 製造数, 平均速度, ロス率.
 *   The file has no date, so the date is supplied by the caller.
 */

export type Cell = string | number | null | undefined
export type Rows = Cell[][]

/** Lower-case-free normalisation: full-width/half-width folded, whitespace removed. */
export function norm(value: Cell): string {
  const text = value === null || value === undefined ? '' : String(value)
  return text.normalize('NFKC').replace(/\s+/g, '')
}

/** Reads a time such as "10:59" or "1:05:00" as minutes. Returns null for anything else. */
export function toMinutes(value: Cell): number | null {
  if (value === null || value === undefined) return null
  const match = String(value).trim().match(/^(\d+):(\d{2})(?::(\d{2}))?$/)
  if (!match) return null
  const [, hours, minutes, seconds] = match
  return Number(hours) * 60 + Number(minutes) + (seconds ? Number(seconds) / 60 : 0)
}

/** Reads a number from a cell. Handles commas and trailing spaces. Returns null for anything else. */
export function toNum(value: Cell): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (value === null || value === undefined) return null
  const text = String(value).replace(/[,\s%]/g, '')
  if (text === '') return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

export type Layout = 'monthly' | 'daily' | 'generic'

/** All daily process names for a press, normalised for matching. */
export function dailyLabels(item: PressMapping): string[] {
  const labels = Array.isArray(item.dailyLabel) ? item.dailyLabel : item.dailyLabel ? [item.dailyLabel] : []
  return labels.map((label) => norm(label))
}

/** Works out which layout a sheet uses. */
export function detectLayout(rows: Rows): Layout {
  // Same normalisation as the cell values, so the ㎡ in the label matches.
  const productionLabel = norm('生産㎡/時間')
  const hasMonthly =
    rows.some((r) => norm(r[1]) === '項目') && rows.some((r) => norm(r[1]).startsWith(productionLabel))
  if (hasMonthly) return 'monthly'
  const hasDaily = rows.some((r) => r.some((c) => norm(c) === '平均速度'))
  if (hasDaily) return 'daily'
  return 'generic'
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * The year and month of a monthly sheet as "YYYY-MM", or null when not found.
 * Either separate cells ("2026" and "11月" in column B near the top), or a title such as
 * "2016年8月度 生産日報" in any cell near the top.
 */
export function monthOfSheet(rows: Rows): string | null {
  let year: string | null = null
  let month: string | null = null
  for (const row of rows.slice(0, 20)) {
    const cell = norm(row[1])
    if (year === null && /^\d{4}$/.test(cell)) year = cell
    const m = cell.match(/^(\d{1,2})月$/)
    if (month === null && m) month = pad(Number(m[1]))
    for (const value of row) {
      const title = norm(value).match(/(\d{4})年\s*(\d{1,2})月/)
      if (title) {
        if (year === null) year = title[1]
        if (month === null) month = pad(Number(title[2]))
      }
    }
  }
  return year !== null && month !== null ? `${year}-${month}` : null
}

/** Parses the wide monthly sheet into one record per press per day. */
export function parseMonthlySheet(rows: Rows, mapping: PressMapping[], fileName: string): ImportResult {
  const errors: string[] = []
  const records: DailyRecord[] = []

  const headerIndex = rows.findIndex((r) => norm(r[1]) === '項目')
  if (headerIndex < 0) {
    return { fileName, records, errors: ['Monthly sheet: the "項目" header row was not found.'] }
  }

  const yearMonth = monthOfSheet(rows)
  if (yearMonth === null) {
    return { fileName, records, errors: ['Monthly sheet: year and month were not found.'] }
  }
  const [year, month] = yearMonth.split('-')
  // The 予算 (monthly goal) column is in the same header row as the day numbers.
  const budgetColumn = rows[headerIndex].findIndex((cell) => norm(cell) === '予算')
  const goals: PressGoal[] = []

  // Day columns: integers 1–31 in the header row, from column D onwards.
  const dayColumns = new Map<number, number>()
  rows[headerIndex].forEach((cell, column) => {
    if (column < 3) return
    const day = toNum(cell)
    if (day !== null && Number.isInteger(day) && day >= 1 && day <= 31) {
      dayColumns.set(column, day)
    }
  })

  for (const item of mapping) {
    if (!item.monthlyLabel) continue
    const label = norm(item.monthlyLabel)
    const start = rows.findIndex((r) => norm(r[0]) === label)
    if (start < 0) {
      errors.push(`Monthly sheet: section "${item.monthlyLabel}" not found.`)
      continue
    }
    // The section runs until the next labelled row in column A.
    let end = start + 1
    while (end < rows.length && norm(rows[end][0]) === '') end++
    const section = rows.slice(start, end)

    const speedRow =
      section.find((r) => norm(r[1]).startsWith(norm('生産㎡/時間'))) ??
      section.find((r) => norm(r[1]).startsWith(norm('操業速度'))) ??
      section.find((r) => norm(r[1]).startsWith(norm('運転速度')))
    const lossRow = section.find((r) => norm(r[1]) === 'ロス(%)')
    // 運転速度 (枚/分) is the monthly sheets/min row.
    const sheetsRow = section.find((r) => norm(r[1]).startsWith(norm('運転速度')))
    // Operating time (分). Only some sections have this row; others get null.
    const operatingRow = section.find((r) => norm(r[1]) === norm('運転時間(分)'))

    if (budgetColumn >= 0) {
      goals.push({
        press: item.name,
        speed: speedRow ? toNum(speedRow[budgetColumn]) : null,
        loss: lossRow ? toNum(lossRow[budgetColumn]) : null,
      })
    }

    for (const [column, day] of dayColumns) {
      const speed = speedRow ? toNum(speedRow[column]) : null
      const loss = lossRow ? toNum(lossRow[column]) : null
      const operatingMinutes = operatingRow ? toNum(operatingRow[column]) : null
      const sheetsPerMinute = sheetsRow ? toNum(sheetsRow[column]) : null
      if (speed === null && loss === null && operatingMinutes === null && sheetsPerMinute === null) continue
      records.push({
        date: `${year}-${month}-${pad(day)}`,
        press: item.name,
        speed,
        lossRatePercent: loss,
        productionCount: null,
        operatingMinutes,
        sheetsPerMinute,
      })
    }
  }

  return { fileName, records, goals, errors }
}

/** Parses the daily process file. The date is not in the file, so the caller supplies it. */
export function parseDailySheet(
  rows: Rows,
  mapping: PressMapping[],
  dailyDate: string,
  fileName: string,
): ImportResult {
  const errors: string[] = []
  const headerIndex = rows.findIndex((r) => r.some((c) => norm(c) === '平均速度'))
  if (headerIndex < 0) {
    return { fileName, records: [], errors: ['Daily file: the header row was not found.'] }
  }

  const header = rows[headerIndex].map((c) => norm(c))
  const col = {
    process: header.indexOf('工程'),
    count: header.indexOf('製造数'),
    speed: header.indexOf('平均速度'),
    loss: header.indexOf('ロス率'),
    lossCount: header.indexOf('ロス数'),
    area: header.indexOf('平米'),
    through: header.indexOf('通し数'),
    // 工数 is read as operating time (assumed; to be confirmed).
    operating: header.indexOf('工数'),
  }
  // Operating time is optional; the other columns are required.
  const missing = Object.entries(col)
    .filter(([name, index]) => index < 0 && name !== 'operating' && name !== 'lossCount' && name !== 'through')
    .map(([name]) => name)
  if (missing.length > 0) {
    return { fileName, records: [], errors: [`Daily file: missing column(s): ${missing.join(', ')}`] }
  }

  // All rows of one press are added up for the day:
  // speed (m²/h) = Σ平米 ÷ Σ工数 (hours), loss = Σロス数 ÷ Σ通し数 × 100.
  type Totals = { count: number; area: number; through: number; lossCount: number; hasLoss: boolean; operating: number | null; sheetWeighted: number; sheetWeight: number }
  const totals = new Map<string, Totals>()
  for (const row of rows.slice(headerIndex + 1)) {
    const processName = norm(row[col.process])
    if (processName === '') continue
    const count = toNum(row[col.count])
    if (count === null || count <= 0) continue

    const item = mapping.find((m) => dailyLabels(m).includes(processName))
    if (!item) continue

    const t = totals.get(item.name) ?? { count: 0, area: 0, through: 0, lossCount: 0, hasLoss: false, operating: null, sheetWeighted: 0, sheetWeight: 0 }
    t.count += count
    const area = col.area >= 0 ? toNum(row[col.area]) : null
    if (area !== null) t.area += area
    // Sheets/min is weighted by production count (製造数), as the dashboard shows it.
    const sheetSpeed = col.speed >= 0 ? toNum(row[col.speed]) : null
    if (sheetSpeed !== null) {
      t.sheetWeighted += sheetSpeed * count
      t.sheetWeight += count
    }
    const lossCount = col.lossCount >= 0 ? toNum(row[col.lossCount]) : null
    // Loss is only counted for rows that have a loss count. Loss rate = ロス数 ÷ 製造数 (requirements).
    if (lossCount !== null) {
      t.through += count
      t.lossCount += lossCount
      t.hasLoss = true
    }
    if (col.operating >= 0) {
      const minutes = toMinutes(row[col.operating])
      if (minutes !== null) t.operating = (t.operating ?? 0) + minutes
    }
    totals.set(item.name, t)
  }

  const byPress = new Map<string, DailyRecord>()
  for (const [press, t] of totals) {
    byPress.set(press, {
      date: dailyDate,
      press,
      // Today's production rate (m²/h) = 平米 ÷ 工数 (hours), summed over the press's rows.
      speed: t.area > 0 && t.operating !== null && t.operating > 0 ? t.area / (t.operating / 60) : null,
      lossRatePercent: t.hasLoss && t.through > 0 ? (t.lossCount / t.through) * 100 : null,
      productionCount: t.count,
      operatingMinutes: t.operating,
      sheetsPerMinute: t.sheetWeight > 0 ? t.sheetWeighted / t.sheetWeight : null,
    })
  }

  if (byPress.size === 0) {
    const found = [...new Set(rows.slice(headerIndex + 1).map((r) => String(r[col.process] ?? '').trim()))]
      .filter((name) => name !== '')
    const expected = mapping.flatMap((m) => dailyLabels(m))
    errors.push(
      `Daily file: no rows matched the press mapping. Processes in file: ${found.join(', ') || 'none'}. Mapping expects: ${expected.join(', ') || 'none'}.`,
    )
  }
  return { fileName, records: [...byPress.values()], errors }
}
