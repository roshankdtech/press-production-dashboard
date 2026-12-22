import type { Judgment } from '../types/config'
import type { DashboardStatus, DashboardView } from './dashboard'
import type { OverallJudgment } from './judgment'
import { browserStorage, type KeyValueStorage } from './settingsStore'
import type { PressGoal } from './importFile'
import type { DailyRecord } from '../types/records'

/**
 * History (WP7). Stored in this browser only (localStorage).
 * One entry per date. Analyzing the same date again replaces that entry.
 */

export interface HistoryPress {
  press: string
  /** Monthly goal (予算) for speed and loss, from the monthly sheet. Null when not known. */
  goalSpeed?: number | null
  goalLoss?: number | null
  /** The month's daily values for this press (monthly sheet), used for the chart and month to date. */
  monthSeries?: { date: string; speed: number | null; loss: number | null; sheets?: number | null }[]
  /** Today's speed in sheets/min (weighted by production count). */
  sheetSpeedToday?: number | null
  overall: OverallJudgment
  speedToday: number | null
  speedAverage: number | null
  speedDiffPercent: number | null
  speedJudgment: Judgment
  lossToday: number | null
  lossAverage: number | null
  lossDiffPercent: number | null
  lossJudgment: Judgment
  comment: string | null
  /** Speed and loss comments, shown in their own boxes. */
  speedComment: string | null
  lossComment: string | null
}

export interface HistoryEntry {
  /** YYYY-MM-DD */
  date: string
  /** ISO time when the analysis was saved. */
  savedAt: string
  status: DashboardStatus
  presses: HistoryPress[]
}

const STORAGE_KEY = 'press-comment-poc.history'

/** Oldest entries are dropped beyond this count, to stay within browser storage limits. */
export const MAX_HISTORY_ENTRIES = 366

/** Converts a dashboard view into a history entry (WP7.1). */
/** Goals and monthly daily values saved with each result, so the user page can show the same chart. */
export interface SavedExtras {
  goals: PressGoal[]
  series: DailyRecord[]
}

export function entryFromView(view: DashboardView, savedAt: string, extras?: SavedExtras): HistoryEntry {
  return {
    date: view.date,
    savedAt,
    status: view.status,
    presses: view.presses.map((p) => ({
      press: p.judgment.press,
      goalSpeed: extras?.goals.find((g) => g.press === p.judgment.press)?.speed ?? null,
      goalLoss: extras?.goals.find((g) => g.press === p.judgment.press)?.loss ?? null,
      monthSeries: (extras?.series ?? [])
        .filter((r) => r.press === p.judgment.press)
        .map((r) => ({ date: r.date, speed: r.speed, loss: r.lossRatePercent, sheets: r.sheetsPerMinute ?? null })),
      overall: p.judgment.overall,
      speedToday: p.judgment.speed.today,
      sheetSpeedToday: p.judgment.sheetsPerMinute ?? null,
      speedAverage: p.judgment.speed.average,
      speedDiffPercent: p.judgment.speed.diffPercent,
      speedJudgment: p.judgment.speed.judgment,
      lossToday: p.judgment.loss.today,
      lossAverage: p.judgment.loss.average,
      lossDiffPercent: p.judgment.loss.diffPercent,
      lossJudgment: p.judgment.loss.judgment,
      comment: p.mainComment,
      speedComment: p.comments.speed ?? null,
      lossComment: p.comments.loss ?? null,
    })),
  }
}

function isEntry(value: unknown): value is HistoryEntry {
  const v = value as Partial<HistoryEntry> | null
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.date === 'string' &&
    typeof v.savedAt === 'string' &&
    Array.isArray(v.presses)
  )
}

function byDateDesc(a: HistoryEntry, b: HistoryEntry): number {
  return a.date < b.date ? 1 : a.date > b.date ? -1 : 0
}

/** All saved entries, newest first. Returns [] when nothing is stored or it can't be read. */
export function loadHistory(storage: KeyValueStorage | null = browserStorage()): HistoryEntry[] {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isEntry).sort(byDateDesc)
  } catch {
    return []
  }
}

/**
 * Saves an entry, replacing any entry for the same date.
 * Returns the updated list even if storage is unavailable (then it lasts until reload).
 */
export function saveHistoryEntry(
  entry: HistoryEntry,
  storage: KeyValueStorage | null = browserStorage(),
): HistoryEntry[] {
  const others = loadHistory(storage).filter((e) => e.date !== entry.date)
  const next = [entry, ...others].sort(byDateDesc).slice(0, MAX_HISTORY_ENTRIES)
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: keep the list in memory only.
  }
  return next
}

function csvCell(value: string | number | null): string {
  if (value === null) return ''
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const CSV_HEADER = [
  'date',
  'press',
  'overall',
  'speed_today',
  'speed_average',
  'speed_diff_percent',
  'speed_judgment',
  'loss_today',
  'loss_average',
  'loss_diff_percent',
  'loss_judgment',
  'comment',
  'saved_at',
  'status',
]

/** Converts history to CSV text (WP7.3). Use a BOM when writing the file so Excel reads Japanese. */
export function historyToCsv(entries: HistoryEntry[]): string {
  const lines: string[] = [CSV_HEADER.join(',')]
  for (const entry of entries) {
    if (entry.presses.length === 0) {
      lines.push(
        [entry.date, '', '', '', '', '', '', '', '', '', '', '', entry.savedAt, entry.status]
          .map(csvCell)
          .join(','),
      )
      continue
    }
    for (const p of entry.presses) {
      lines.push(
        [
          entry.date,
          p.press,
          p.overall,
          p.speedToday,
          p.speedAverage,
          p.speedDiffPercent,
          p.speedJudgment,
          p.lossToday,
          p.lossAverage,
          p.lossDiffPercent,
          p.lossJudgment,
          p.comment,
          entry.savedAt,
          entry.status,
        ]
          .map(csvCell)
          .join(','),
      )
    }
  }
  return lines.join('\n')
}

function round2(value: number | null): number | null {
  return value === null ? null : Math.round(value * 100) / 100
}

/**
 * CSV of the comparisons shown on the screen: one line per complete speed and loss comparison,
 * with Japanese headings and no press names. Use a BOM when writing the file so Excel reads Japanese.
 */
/** Monthly average of sheets/min up to and including `date`, from the saved month series. */
export function sheetsAverageOf(p: HistoryPress, date: string): number | null {
  const values = (p.monthSeries ?? [])
    .filter((r) => r.date <= date && r.sheets !== null && r.sheets !== undefined)
    .map((r) => r.sheets as number)
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null
}

/** Percent difference of today's value from the average, or null. */
export function diffPercentOf(today: number | null, average: number | null): number | null {
  return today === null || average === null || average === 0 ? null : ((today - average) / average) * 100
}

/** Reference result words for one saved press: Area above/below, Speed slower/faster, Loss higher/lower. */
export function resultWords(p: HistoryPress, date: string) {
  const sheetsAverage = sheetsAverageOf(p, date)
  const sheetsToday = p.sheetSpeedToday ?? null
  return {
    sheetsAverage,
    sheetsDiffPercent: diffPercentOf(sheetsToday, sheetsAverage),
    areaUp: p.speedToday !== null && p.speedAverage !== null ? p.speedToday >= p.speedAverage : null,
    speedSlow: sheetsToday !== null && sheetsAverage !== null ? sheetsToday < sheetsAverage : null,
    lossHigh: p.lossToday !== null && p.lossAverage !== null ? p.lossToday > p.lossAverage : null,
  }
}

const AREA_JA = { up: '上回っています', down: '下回っています' }
const SPEED_JA = { slow: '遅め', fast: '速め' }
const LOSS_JA = { high: '多め', low: '少なめ' }

export function comparisonCsv(entries: HistoryEntry[]): string {
  const header = [
    '日付',
    '号機',
    '平米 本日 (m²/h)',
    '平米 月平均 (m²/h)',
    '平米 差 (%)',
    '平米 結果',
    'スピード 本日 (枚/分)',
    'スピード 月平均 (枚/分)',
    'スピード 差 (%)',
    'スピード 結果',
    'ロス 本日 (%)',
    'ロス 月平均 (%)',
    'ロス 差 (%)',
    'ロス 結果',
    '保存日時',
  ]
  const lines: string[] = [header.map(csvCell).join(',')]
  for (const entry of entries) {
    for (const p of entry.presses) {
      if (p.speedToday === null || p.speedAverage === null || p.lossToday === null || p.lossAverage === null) continue
      const w = resultWords(p, entry.date)
      lines.push(
        [
          entry.date,
          p.press,
          round2(p.speedToday),
          round2(p.speedAverage),
          round2(p.speedDiffPercent),
          w.areaUp === null ? null : w.areaUp ? AREA_JA.up : AREA_JA.down,
          round2(p.sheetSpeedToday ?? null),
          round2(w.sheetsAverage),
          round2(w.sheetsDiffPercent),
          w.speedSlow === null ? null : w.speedSlow ? SPEED_JA.slow : SPEED_JA.fast,
          round2(p.lossToday),
          round2(p.lossAverage),
          round2(p.lossDiffPercent),
          w.lossHigh === null ? null : w.lossHigh ? LOSS_JA.high : LOSS_JA.low,
          entry.savedAt.replace('T', ' ').slice(0, 16),
        ]
          .map(csvCell)
          .join(','),
      )
    }
  }
  return lines.join('\n')
}
