import { describe, expect, it } from 'vitest'
import config from '../public/config.json'
import type { AppConfig } from '../src/types/config'
import { buildDashboard, pressNames } from '../src/logic/dashboard'
import { makeDemoRecords } from '../src/logic/demoData'
import { formatDiff, formatValue } from '../src/logic/format'
import { judgmentStyle, overallStyle } from '../src/logic/judgmentStyle'

const cfg = config as AppConfig
const DATE = '2026-11-18'
const OPTIONS = { closureDay: false, interim: false, apiKey: '', model: 'm' }

describe('formatting (WP6.1)', () => {
  it('shows one decimal place and a dash for missing values', () => {
    expect(formatValue(4.56)).toBe('4.6')
    expect(formatValue(null)).toBe('—')
  })

  it('uses ▲ for up or equal and ▼ for down, with %', () => {
    expect(formatDiff(5)).toBe('▲ 5.0%')
    expect(formatDiff(0)).toBe('▲ 0.0%')
    expect(formatDiff(-3.25)).toBe('▼ 3.3%')
    expect(formatDiff(null)).toBe('—')
  })
})

describe('judgment colours and labels (WP6.2)', () => {
  it('gives every judgment a visible text label', () => {
    for (const j of ['good', 'on_par', 'needs_attention', 'to_be_checked', 'data_under_review'] as const) {
      expect(judgmentStyle(j).label.length).toBeGreaterThan(0)
    }
  })

  it('maps attention_present to the attention style', () => {
    expect(overallStyle('attention_present')).toEqual(judgmentStyle('needs_attention'))
  })
})

describe('buildDashboard (WP6.1, 6.4, 6.5)', () => {
  it('shows one card for the demo press P1', async () => {
    const records = makeDemoRecords(DATE, 'normal')
    const view = await buildDashboard(records, DATE, cfg, OPTIONS)
    expect(view.presses.map((p) => p.judgment.press)).toEqual(['P1'])
    expect(view.status).toBe('ok')
  })

  it('gives P1 an overall good state on the normal scenario', async () => {
    const view = await buildDashboard(makeDemoRecords(DATE, 'normal'), DATE, cfg, OPTIONS)
    expect(view.presses[0].judgment.overall).toBe('good')
    expect(view.summary).toEqual({ good: 1, onPar: 0, attention: 0, underReview: 0 })
  })

  it('reports attention when today is well below average (not used by the demo)', async () => {
    const records = [
      ...makeDemoRecords(DATE, 'waiting'),
      { date: DATE, press: 'P1', speed: 90, lossRatePercent: 7.5, productionCount: null },
    ]
    const view = await buildDashboard(records, DATE, cfg, OPTIONS)
    expect(view.presses[0].judgment.overall).toBe('attention_present')
    expect(view.presses[0].mainComment).toBe(cfg.fallbackPhrases.overall_attention_present)
    expect(view.summary.attention).toBe(1)
  })

  it('shows the waiting state when no press has today\'s row', async () => {
    const view = await buildDashboard(makeDemoRecords(DATE, 'waiting'), DATE, cfg, OPTIONS)
    expect(view.status).toBe('waiting')
    expect(view.presses.every((p) => !p.judgment.hasTodayData)).toBe(true)
    expect(view.summary.underReview).toBe(1)
  })

  it('shows the no-data state on a closure day, with no cards', async () => {
    const view = await buildDashboard(makeDemoRecords(DATE, 'closure'), DATE, cfg, {
      ...OPTIONS,
      closureDay: true,
    })
    expect(view.status).toBe('no_data_today')
    expect(view.presses).toEqual([])
  })

  it('uses fixed phrases when there is no key', async () => {
    const view = await buildDashboard(makeDemoRecords(DATE, 'normal'), DATE, cfg, OPTIONS)
    expect(view.presses[0].mainComment).toBe(cfg.fallbackPhrases.overall_good)
  })
})

describe('pressNames', () => {
  it('sorts numerically within names', () => {
    const names = pressNames([
      { date: DATE, press: 'P10', speed: 1, lossRatePercent: 1, productionCount: null },
      { date: DATE, press: 'P2', speed: 1, lossRatePercent: 1, productionCount: null },
    ])
    expect(names).toEqual(['P2', 'P10'])
  })
})
