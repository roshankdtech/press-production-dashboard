import { localeTag } from './i18n'
import type { DashboardView, PressView } from './dashboard'
import type { HistoryEntry } from './historyStore'

/** Rebuilds the comparison screen from one saved entry (the same boxes the admin sees). */
export function viewFromEntry(entry: HistoryEntry): DashboardView {
  const time = new Date(entry.savedAt).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
  const presses: PressView[] = entry.presses.map((p) => ({
    judgment: {
      press: p.press,
      date: entry.date,
      hasTodayData: p.speedToday !== null || p.lossToday !== null,
      speed: {
        metric: 'speed',
        today: p.speedToday,
        average: p.speedAverage,
        days: 0,
        diffPercent: p.speedDiffPercent,
        judgment: p.speedJudgment,
      },
      loss: {
        metric: 'lossRatePercent',
        today: p.lossToday,
        average: p.lossAverage,
        days: 0,
        diffPercent: p.lossDiffPercent,
        judgment: p.lossJudgment,
      },
      overall: p.overall,
      cautious: false,
      sheetsPerMinute: p.sheetSpeedToday ?? null,
    },
    comments: {
      ...(p.speedComment ? { speed: p.speedComment } : {}),
      ...(p.lossComment ? { loss: p.lossComment } : {}),
    },
    mainComment: p.comment,
    updatedAt: time,
  }))
  const summary = { good: 0, onPar: 0, attention: 0, underReview: 0 }
  for (const press of presses) {
    const o = press.judgment.overall
    if (o === 'good') summary.good++
    else if (o === 'on_par') summary.onPar++
    else if (o === 'attention_present') summary.attention++
    else summary.underReview++
  }
  return { status: entry.status, date: entry.date, updatedAt: time, presses, summary }
}
