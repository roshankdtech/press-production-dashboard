import { describe, expect, it } from 'vitest'
import config from '../public/config.json'
import type { AppConfig } from '../src/types/config'
import type { DailyRecord } from '../src/types/records'
import { calculateBaseline, isValidValue } from '../src/logic/average'
import {
  judgeLoss,
  judgeOverall,
  judgePress,
  judgeSpeed,
  percentDifference,
} from '../src/logic/judgment'

const cfg = config as AppConfig
const TODAY = '2026-11-18'
const PRESS = 'P1'

function rec(date: string, speed: number | null, loss: number | null, press = PRESS): DailyRecord {
  return { date, press, speed, lossRatePercent: loss, productionCount: null }
}

describe('percentDifference', () => {
  it('computes relative difference in percent', () => {
    expect(percentDifference(110, 100)).toBeCloseTo(10)
    expect(percentDifference(90, 100)).toBeCloseTo(-10)
  })

  it('returns null when the average is zero', () => {
    expect(percentDifference(5, 0)).toBeNull()
  })
})

describe('speed judgment (good ≥ +3%, attention < −3%)', () => {
  it('treats +3% exactly as good', () => {
    expect(judgeSpeed(3, cfg)).toBe('good')
  })
  it('treats −3% exactly as on par', () => {
    expect(judgeSpeed(-3, cfg)).toBe('on_par')
  })
  it('treats just under −3% as needs attention', () => {
    expect(judgeSpeed(-3.01, cfg)).toBe('needs_attention')
  })
  it('treats 0% as on par', () => {
    expect(judgeSpeed(0, cfg)).toBe('on_par')
  })
})

describe('loss judgment (good ≤ −10%, attention > +10%, to be checked > +25%)', () => {
  it('treats −10% exactly as good', () => {
    expect(judgeLoss(-10, cfg)).toBe('good')
  })
  it('treats +10% exactly as on par', () => {
    expect(judgeLoss(10, cfg)).toBe('on_par')
  })
  it('treats just above +10% as needs attention', () => {
    expect(judgeLoss(10.01, cfg)).toBe('needs_attention')
  })
  it('treats +25% exactly as needs attention, not to be checked', () => {
    expect(judgeLoss(25, cfg)).toBe('needs_attention')
  })
  it('treats just above +25% as to be checked', () => {
    expect(judgeLoss(25.01, cfg)).toBe('to_be_checked')
  })
})

describe('validation (WP3.5)', () => {
  it('excludes speed of 0 and below', () => {
    expect(isValidValue('speed', 0, cfg)).toBe(false)
    expect(isValidValue('speed', -1, cfg)).toBe(false)
    expect(isValidValue('speed', 0.1, cfg)).toBe(true)
  })
  it('excludes loss above 100% and negative loss', () => {
    expect(isValidValue('lossRatePercent', 101, cfg)).toBe(false)
    expect(isValidValue('lossRatePercent', -1, cfg)).toBe(false)
    expect(isValidValue('lossRatePercent', 100, cfg)).toBe(true)
    expect(isValidValue('lossRatePercent', 0, cfg)).toBe(true)
  })
  it('excludes missing values', () => {
    expect(isValidValue('speed', null, cfg)).toBe(false)
    expect(isValidValue('lossRatePercent', Number.NaN, cfg)).toBe(false)
  })
})

describe('baseline / monthly average (WP3.1, WP3.2)', () => {
  it('averages 1st through yesterday, simple daily average', () => {
    const records = [rec('2026-11-01', 100, 2), rec('2026-11-02', 110, 4), rec('2026-11-03', 120, 6)]
    const base = calculateBaseline(records, PRESS, TODAY, 'speed', cfg)
    expect(base.average).toBeCloseTo(110)
    expect(base.days).toBe(3)
  })

  it('excludes today even when the monthly file already contains it', () => {
    const records = [rec('2026-11-01', 100, 2), rec('2026-11-18', 500, 2)]
    const base = calculateBaseline(records, PRESS, TODAY, 'speed', cfg)
    expect(base.average).toBeCloseTo(100)
    expect(base.days).toBe(1)
  })

  it('excludes dates after today', () => {
    const records = [rec('2026-11-01', 100, 2), rec('2026-11-20', 500, 2)]
    expect(calculateBaseline(records, PRESS, TODAY, 'speed', cfg).average).toBeCloseTo(100)
  })

  it('ignores rows from other months and other presses', () => {
    const records = [
      rec('2026-10-30', 999, 2),
      rec('2026-11-01', 100, 2),
      rec('2026-11-02', 999, 2, 'P2'),
    ]
    const base = calculateBaseline(records, PRESS, TODAY, 'speed', cfg)
    expect(base.average).toBeCloseTo(100)
    expect(base.days).toBe(1)
  })

  it('skips invalid values when averaging', () => {
    const records = [rec('2026-11-01', 100, 2), rec('2026-11-02', 0, 150), rec('2026-11-03', 120, 4)]
    const speedBase = calculateBaseline(records, PRESS, TODAY, 'speed', cfg)
    expect(speedBase.average).toBeCloseTo(110)
    expect(speedBase.days).toBe(2)

    const lossBase = calculateBaseline(records, PRESS, TODAY, 'lossRatePercent', cfg)
    expect(lossBase.average).toBeCloseTo(3)
    expect(lossBase.days).toBe(2)
  })

  it('returns no average when there are no past days (first day of month)', () => {
    const base = calculateBaseline([rec('2026-11-18', 100, 2)], PRESS, TODAY, 'speed', cfg)
    expect(base).toEqual({ average: null, days: 0 })
  })
})

describe('overall judgment (WP3.6)', () => {
  it('gives attention_present when speed is good but loss needs attention', () => {
    expect(judgeOverall('good', 'needs_attention')).toBe('attention_present')
  })
  it('gives attention_present when loss is to be checked', () => {
    expect(judgeOverall('on_par', 'to_be_checked')).toBe('attention_present')
  })
  it('gives good when at least one metric is good and none need attention', () => {
    expect(judgeOverall('good', 'on_par')).toBe('good')
    expect(judgeOverall('on_par', 'good')).toBe('good')
  })
  it('gives on_par when both metrics are on par', () => {
    expect(judgeOverall('on_par', 'on_par')).toBe('on_par')
  })
  it('ignores metrics under review', () => {
    expect(judgeOverall('data_under_review', 'good')).toBe('good')
    expect(judgeOverall('data_under_review', 'data_under_review')).toBe('data_under_review')
  })
})

describe('judgePress (WP3.3, 3.4, 3.6, 3.7)', () => {
  const history = [
    rec('2026-11-01', 100, 5),
    rec('2026-11-02', 100, 5),
    rec('2026-11-03', 100, 5),
  ]

  it('judges speed good and loss needing attention, producing attention_present', () => {
    const records = [...history, rec(TODAY, 110, 16)]
    const result = judgePress(records, PRESS, TODAY, cfg)

    expect(result.hasTodayData).toBe(true)
    expect(result.speed.diffPercent).toBeCloseTo(10)
    expect(result.speed.judgment).toBe('good')
    expect(result.loss.diffPercent).toBeCloseTo(220)
    expect(result.loss.judgment).toBe('to_be_checked')
    expect(result.overall).toBe('attention_present')
    expect(result.cautious).toBe(false)
  })

  it('reports data under review when today has no row', () => {
    const result = judgePress(history, PRESS, TODAY, cfg)
    expect(result.hasTodayData).toBe(false)
    expect(result.speed.judgment).toBe('data_under_review')
    expect(result.loss.judgment).toBe('data_under_review')
    expect(result.overall).toBe('data_under_review')
  })

  it('reports data under review for speed of 0 today, without affecting loss', () => {
    const result = judgePress([...history, rec(TODAY, 0, 5)], PRESS, TODAY, cfg)
    expect(result.speed.judgment).toBe('data_under_review')
    expect(result.loss.judgment).toBe('on_par')
    expect(result.overall).toBe('on_par')
  })

  it('reports data under review for loss above 100% today', () => {
    const result = judgePress([...history, rec(TODAY, 100, 120)], PRESS, TODAY, cfg)
    expect(result.loss.judgment).toBe('data_under_review')
    expect(result.speed.judgment).toBe('on_par')
  })

  it('flags cautious comparison when fewer than the minimum days are available', () => {
    const result = judgePress([rec('2026-11-01', 100, 5), rec(TODAY, 100, 5)], PRESS, TODAY, cfg)
    expect(result.cautious).toBe(true)
    expect(result.speed.days).toBe(1)
  })

  it('reports no comparison on the first day of the month', () => {
    const result = judgePress([rec(TODAY, 100, 5)], PRESS, TODAY, cfg)
    expect(result.speed.average).toBeNull()
    expect(result.speed.judgment).toBe('data_under_review')
    expect(result.cautious).toBe(true)
  })
})
