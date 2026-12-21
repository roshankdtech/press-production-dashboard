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
  monthSeries?: { date: string; speed: number | null; loss: number | null }[]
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
        .map((r) => ({ date: r.date, speed: r.speed, loss: r.lossRatePercent })),
      overall: p.judgment.overall,
      speedToday: p.judgment.speed.today,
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

/** Japanese words for the judgments in the CSV file, independent of the screen language. */
const JUDGMENT_JA: Record<string, string> = {
  good: '良好',
  on_par: '平均なみ',
  needs_attention: '注意',
  to_be_checked: '要確認',
  data_under_review: 'データ確認中',
}

function round2(value: number | null): number | null {
  return value === null ? null : Math.round(value * 100) / 100
}

/**
 * CSV of the comparisons shown on the screen: one line per complete speed and loss comparison,
 * with Japanese headings and no press names. Use a BOM when writing the file so Excel reads Japanese.
 */
export function comparisonCsv(entries: HistoryEntry[]): string {
  const header = [
    '日付',
    'スピード 本日 (m/分)',
    'スピード 月平均 (m/分)',
    'スピード 差 (%)',
    'スピード 判定',
    'ロス 本日 (%)',
    'ロス 月平均 (%)',
    'ロス 差 (%)',
    'ロス 判定',
    '保存日時',
  ]
  const lines: string[] = [header.map(csvCell).join(',')]
  for (const entry of entries) {
    for (const p of entry.presses) {
      if (p.speedToday === null || p.speedAverage === null || p.lossToday === null || p.lossAverage === null) continue
      lines.push(
        [
          entry.date,
          round2(p.speedToday),
          round2(p.speedAverage),
          round2(p.speedDiffPercent),
          JUDGMENT_JA[p.speedJudgment] ?? p.speedJudgment,
          round2(p.lossToday),
          round2(p.lossAverage),
          round2(p.lossDiffPercent),
          JUDGMENT_JA[p.lossJudgment] ?? p.lossJudgment,
          entry.savedAt.replace('T', ' ').slice(0, 16),
        ]
          .map(csvCell)
          .join(','),
      )
    }
  }
  return lines.join('\n')
}
