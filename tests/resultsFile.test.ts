import { describe, expect, it } from 'vitest'
import { toDashboardView, type ResultsFile } from '../src/logic/resultsFile'

const sample: ResultsFile = {
  updatedAt: '2026-11-21T09:30:00.000Z',
  reportDate: '2026-11-21',
  status: 'ok',
  presses: [
    {
      press: '1号機', hasTodayData: true, overall: 'attention_present', cautious: false,
      speed: { today: 88.5, average: 109.5, diffPercent: -19.2, judgment: 'needs_attention' },
      loss: { today: 3.5, average: 1.6, diffPercent: 114.4, judgment: 'to_be_checked' },
      comment: 'Comment A',
    },
    {
      press: '2号機', hasTodayData: true, overall: 'good', cautious: true,
      speed: { today: 165, average: 160, diffPercent: 3.1, judgment: 'good' },
      loss: { today: 1.0, average: 1.2, diffPercent: -16.7, judgment: 'good' },
      comment: null,
    },
  ],
}

describe('results.json to dashboard view (task 4.1)', () => {
  it('keeps the report date, status, and each press figure', () => {
    const view = toDashboardView(sample)
    expect(view.date).toBe('2026-11-21')
    expect(view.status).toBe('ok')
    expect(view.presses.map((p) => p.judgment.press)).toEqual(['1号機', '2号機'])
    expect(view.presses[0].judgment.speed.today).toBe(88.5)
    expect(view.presses[0].judgment.loss.judgment).toBe('to_be_checked')
    expect(view.presses[0].mainComment).toBe('Comment A')
  })

  it('counts the summary by overall judgment', () => {
    const view = toDashboardView(sample)
    expect(view.summary).toEqual({ good: 1, onPar: 0, attention: 1, underReview: 0 })
  })

  it('shows the update time text, and no comment when the file has none', () => {
    const view = toDashboardView(sample)
    expect(view.updatedAt.length).toBeGreaterThan(0)
    expect(view.presses[1].mainComment).toBeNull()
  })
})

describe('stale-data check (task 4.3)', () => {
  const hour = 60 * 60 * 1000
  const updated = '2026-11-21T02:06:00.000Z'
  it('is fresh within the allowed age', async () => {
    const { isStale } = await import('../src/logic/resultsFile')
    expect(isStale(updated, Date.parse(updated) + 25 * hour, 26)).toBe(false)
  })
  it('is stale after the allowed age', async () => {
    const { isStale } = await import('../src/logic/resultsFile')
    expect(isStale(updated, Date.parse(updated) + 27 * hour, 26)).toBe(true)
  })
  it('is stale when the time cannot be read', async () => {
    const { isStale } = await import('../src/logic/resultsFile')
    expect(isStale('not a time', Date.now(), 26)).toBe(true)
  })
})
