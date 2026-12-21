import { localeTag } from './i18n'
import type { AppConfig } from '../types/config'
import type { DailyRecord } from '../types/records'
import { CommentCache } from './commentCache'
import { getComment } from './commentClient'
import { judgePress, type OverallJudgment, type PressJudgment } from './judgment'
import { buildCommentPayloads } from './payload'

export type DashboardStatus = 'ok' | 'waiting' | 'no_data_today'

export interface PressView {
  judgment: PressJudgment
  /** Comment text per target, when one could be produced. */
  comments: Partial<Record<'speed' | 'loss' | 'overall', string>>
  /** Comment shown on the card: overall first, then speed, then loss. */
  mainComment: string | null
  /** Last-updated time text. */
  updatedAt: string
}

export interface DashboardSummary {
  good: number
  onPar: number
  attention: number
  underReview: number
}

export interface DashboardView {
  status: DashboardStatus
  /** Update time as ISO text, when the view comes from results.json (task 4.3). */
  updatedAtIso?: string
  date: string
  updatedAt: string
  presses: PressView[]
  summary: DashboardSummary
}

export interface DashboardOptions {
  /** Monthly sheet rows for the average. Defaults to the records passed in. */
  monthlyRecords?: DailyRecord[]
  /** True on a day when no data is output (closure day). */
  closureDay: boolean
  /** True when the data is interim (requirements 4.2). */
  interim: boolean
  /** Empty string means no key: fixed phrases are used and no request is made. */
  apiKey: string
  model: string
  cache?: CommentCache
}

/** Unique press names, in natural order (P2 before P10). */
export function pressNames(records: DailyRecord[]): string[] {
  const names = new Set(records.map((r) => r.press))
  return [...names].sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }))
}

function currentTimeText(): string {
  return new Date().toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
}

function summarize(presses: PressView[]): DashboardSummary {
  const summary: DashboardSummary = { good: 0, onPar: 0, attention: 0, underReview: 0 }
  for (const press of presses) {
    const overall: OverallJudgment = press.judgment.overall
    if (overall === 'good') summary.good++
    else if (overall === 'on_par') summary.onPar++
    else if (overall === 'attention_present') summary.attention++
    else summary.underReview++
  }
  return summary
}

/**
 * Builds everything the display needs (WP6.1, 6.4, 6.5).
 * Comments come from WP4: with no key, fixed phrases are used.
 */
export async function buildDashboard(
  records: DailyRecord[],
  date: string,
  cfg: AppConfig,
  options: DashboardOptions,
): Promise<DashboardView> {
  const updatedAt = currentTimeText()

  if (options.closureDay) {
    return { status: 'no_data_today', date, updatedAt, presses: [], summary: summarize([]) }
  }

  const hasAnyToday = records.some((r) => r.date === date)
  const presses: PressView[] = []

  for (const press of pressNames(records)) {
    const judgment = judgePress(records, press, date, cfg, options.monthlyRecords)
    const comments: PressView['comments'] = {}

    for (const payload of buildCommentPayloads(judgment, options.interim)) {
      const outcome = await getComment(payload, {
        apiKey: options.apiKey,
        model: options.model,
        cfg,
        cache: options.cache,
      })
      if (outcome.text) {
        const { short, supplement } = outcome.text
        comments[payload.target] = supplement ? `${short} ${supplement}` : short
      }
    }

    presses.push({
      judgment,
      comments,
      mainComment: comments.overall ?? comments.speed ?? comments.loss ?? null,
      updatedAt,
    })
  }

  return {
    status: hasAnyToday ? 'ok' : 'waiting',
    date,
    updatedAt,
    presses,
    summary: summarize(presses),
  }
}
