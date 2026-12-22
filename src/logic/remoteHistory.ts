import type { HistoryEntry, HistoryPress } from './historyStore'
import { supabase } from './supabase'

/** One row of public.press_results, as stored in the database. */
interface ResultRow {
  result_date: string
  press: string
  speed: number | null
  loss_rate_percent: number | null
  month_avg_speed: number | null
  month_avg_loss_percent: number | null
  judgment: string | null
  speed_diff_percent: number | null
  speed_judgment: string | null
  loss_diff_percent: number | null
  loss_judgment: string | null
  comment: string | null
  speed_comment: string | null
  loss_comment: string | null
  status: string | null
  saved_at: string
  goal_speed: number | null
  goal_loss: number | null
  sheets_per_minute: number | null
  month_series: { date: string; speed: number | null; loss: number | null; sheets?: number | null }[] | null
}

/** Saves an analysis, replacing any saved rows for the same dates and presses. Admins only (enforced by the database). */
export async function saveEntry(entry: HistoryEntry, userId: string): Promise<string | null> {
  if (entry.presses.length === 0) return null
  const rows = entry.presses.map((p) => ({
    result_date: entry.date,
    press: p.press,
    speed: p.speedToday,
    loss_rate_percent: p.lossToday,
    month_avg_speed: p.speedAverage,
    month_avg_loss_percent: p.lossAverage,
    judgment: p.overall,
    speed_diff_percent: p.speedDiffPercent,
    speed_judgment: p.speedJudgment,
    loss_diff_percent: p.lossDiffPercent,
    loss_judgment: p.lossJudgment,
    comment: p.comment,
    speed_comment: p.speedComment,
    loss_comment: p.lossComment,
    status: entry.status,
    saved_by: userId,
    saved_at: entry.savedAt,
    goal_speed: p.goalSpeed ?? null,
    goal_loss: p.goalLoss ?? null,
    month_series: p.monthSeries ?? [],
    sheets_per_minute: p.sheetSpeedToday ?? null,
  }))
  const { error } = await supabase.from('press_results').upsert(rows, { onConflict: 'result_date,press' })
  return error ? error.message : null
}

/** All saved history, newest date first, grouped by date. Throws when the database cannot be reached. */
export async function loadEntries(): Promise<HistoryEntry[]> {
  const { data, error } = await supabase
    .from('press_results')
    .select('*')
    .order('result_date', { ascending: false })
    .order('press', { ascending: true })
    .returns<ResultRow[]>()
  if (error) throw new Error(error.message)

  const byDate = new Map<string, HistoryEntry>()
  for (const row of data ?? []) {
    let entry = byDate.get(row.result_date)
    if (!entry) {
      entry = {
        date: row.result_date,
        savedAt: row.saved_at,
        status: (row.status ?? 'ok') as HistoryEntry['status'],
        presses: [],
      }
      byDate.set(row.result_date, entry)
    }
    if (row.saved_at > entry.savedAt) entry.savedAt = row.saved_at
    const press: HistoryPress = {
      press: row.press,
      overall: (row.judgment ?? 'unknown') as HistoryPress['overall'],
      speedToday: row.speed,
      sheetSpeedToday: row.sheets_per_minute,
      speedAverage: row.month_avg_speed,
      speedDiffPercent: row.speed_diff_percent,
      speedJudgment: (row.speed_judgment ?? 'unknown') as HistoryPress['speedJudgment'],
      lossToday: row.loss_rate_percent,
      lossAverage: row.month_avg_loss_percent,
      lossDiffPercent: row.loss_diff_percent,
      lossJudgment: (row.loss_judgment ?? 'unknown') as HistoryPress['lossJudgment'],
      comment: row.comment,
      speedComment: row.speed_comment,
      lossComment: row.loss_comment,
      goalSpeed: row.goal_speed,
      goalLoss: row.goal_loss,
      monthSeries: row.month_series ?? [],
    }
    entry.presses.push(press)
  }
  return [...byDate.values()]
}
