import type { Judgment } from '../types/config'
import type { DashboardStatus, DashboardView } from './dashboard'
import type { OverallJudgment } from './judgment'
import { browserStorage, type KeyValueStorage } from './settingsStore'

/**
 * History (WP7). Stored in this browser only (localStorage).
 * One entry per date. Analyzing the same date again replaces that entry.
 */

export interface HistoryPress {
  press: string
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
export function entryFromView(view: DashboardView, savedAt: string): HistoryEntry {
  return {
    date: view.date,
    savedAt,
    status: view.status,
    presses: view.presses.map((p) => ({
      press: p.judgment.press,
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
