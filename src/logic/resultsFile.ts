import type { Judgment } from '../types/config'
import type { DashboardStatus, DashboardView, PressView } from './dashboard'
import type { MetricResult, OverallJudgment, PressJudgment } from './judgment'
import { localeTag } from './i18n'

/**
 * Task 4.1: reads results.json, written by the Mint import (import/output.ts), and turns it into the dashboard view.
 * The page uses this file when it is served next to results.json. Otherwise it uses the folder buttons.
 */

export interface ResultsMetric {
  today: number | null
  average: number | null
  diffPercent: number | null
  judgment: Judgment
}

export interface ResultsPress {
  press: string
  hasTodayData: boolean
  overall: OverallJudgment
  cautious: boolean
  speed: ResultsMetric
  loss: ResultsMetric
  comment: string | null
}

export interface ResultsFile {
  updatedAt: string
  reportDate: string
  status: DashboardStatus
  presses: ResultsPress[]
}

function timeText(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
}

function metric(m: ResultsMetric, kind: 'speed' | 'lossRatePercent'): MetricResult {
  return {
    metric: kind,
    today: m.today,
    average: m.average,
    // The file does not carry the number of days; the cautious flag is kept from the file.
    days: 0,
    diffPercent: m.diffPercent,
    judgment: m.judgment,
  }
}

/** Converts the file into the same view the dashboard uses for its cards. */
export function toDashboardView(file: ResultsFile): DashboardView {
  const updated = timeText(file.updatedAt)
  const presses: PressView[] = file.presses.map((p) => {
    const judgment: PressJudgment = {
      press: p.press,
      date: file.reportDate,
      hasTodayData: p.hasTodayData,
      speed: metric(p.speed, 'speed'),
      loss: metric(p.loss, 'lossRatePercent'),
      overall: p.overall,
      cautious: p.cautious,
    }
    return { judgment, comments: {}, mainComment: p.comment, updatedAt: updated }
  })

  const summary = { good: 0, onPar: 0, attention: 0, underReview: 0 }
  for (const p of presses) {
    const overall = p.judgment.overall
    if (overall === 'good') summary.good++
    else if (overall === 'on_par') summary.onPar++
    else if (overall === 'attention_present') summary.attention++
    else summary.underReview++
  }

  return { status: file.status, date: file.reportDate, updatedAt: updated, updatedAtIso: file.updatedAt, presses, summary }
}

/** Reads results.json from the same server. Returns null if it is missing or not valid. */
export async function loadResults(url: string): Promise<DashboardView | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return null
    const data = (await response.json()) as Partial<ResultsFile>
    if (typeof data.reportDate !== 'string' || !Array.isArray(data.presses)) return null
    return toDashboardView(data as ResultsFile)
  } catch {
    return null
  }
}

/** True when the update is older than the allowed age, or the time cannot be read (task 4.3). */
export function isStale(updatedAtIso: string, nowMs: number, maxAgeHours: number): boolean {
  const updated = Date.parse(updatedAtIso)
  if (Number.isNaN(updated)) return true
  return nowMs - updated > maxAgeHours * 60 * 60 * 1000
}
