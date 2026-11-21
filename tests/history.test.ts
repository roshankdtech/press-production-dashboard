import { describe, expect, it } from 'vitest'
import config from '../public/config.json'
import type { AppConfig } from '../src/types/config'
import type { KeyValueStorage } from '../src/logic/settingsStore'
import { buildDashboard } from '../src/logic/dashboard'
import { makeDemoRecords } from '../src/logic/demoData'
import {
  entryFromView,
  historyToCsv,
  loadHistory,
  MAX_HISTORY_ENTRIES,
  saveHistoryEntry,
  type HistoryEntry,
} from '../src/logic/historyStore'

const cfg = config as AppConfig
const DATE = '2026-11-18'

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

function entry(date: string, comment: string | null = 'ok'): HistoryEntry {
  return {
    date,
    savedAt: `${date}T09:00:00.000Z`,
    status: 'ok',
    presses: [
      {
        press: 'P1',
        overall: 'good',
        speedToday: 108,
        speedAverage: 100,
        speedDiffPercent: 8,
        speedJudgment: 'good',
        lossToday: 3.5,
        lossAverage: 5,
        lossDiffPercent: -30,
        lossJudgment: 'good',
        comment,
      },
    ],
  }
}

describe('entryFromView (WP7.1)', () => {
  it('saves the figures, judgments, and comment for each press', async () => {
    const view = await buildDashboard(makeDemoRecords(DATE, 'normal'), DATE, cfg, {
      closureDay: false,
      interim: false,
      apiKey: '',
      model: 'm',
    })
    const saved = entryFromView(view, '2026-11-18T09:00:00.000Z')
    expect(saved.date).toBe(DATE)
    expect(saved.status).toBe('ok')
    expect(saved.presses).toHaveLength(1)
    expect(saved.presses[0].overall).toBe('good')
    expect(saved.presses[0].speedJudgment).toBe('good')
    expect(saved.presses[0].comment).toBe(cfg.fallbackPhrases.overall_good)
  })
})

describe('save and load (WP7.1)', () => {
  it('round-trips entries, newest first', () => {
    const storage = memoryStorage()
    saveHistoryEntry(entry('2026-11-01'), storage)
    saveHistoryEntry(entry('2026-11-03'), storage)
    const loaded = loadHistory(storage)
    expect(loaded.map((e) => e.date)).toEqual(['2026-11-03', '2026-11-01'])
  })

  it('replaces the entry for the same date instead of duplicating it', () => {
    const storage = memoryStorage()
    saveHistoryEntry(entry('2026-11-18', 'first'), storage)
    saveHistoryEntry(entry('2026-11-18', 'second'), storage)
    const loaded = loadHistory(storage)
    expect(loaded).toHaveLength(1)
    expect(loaded[0].presses[0].comment).toBe('second')
  })

  it('keeps at most the maximum number of entries, dropping the oldest', () => {
    const storage = memoryStorage()
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 5; i++) {
      const day = new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10)
      saveHistoryEntry(entry(day), storage)
    }
    const loaded = loadHistory(storage)
    expect(loaded).toHaveLength(MAX_HISTORY_ENTRIES)
    expect(loaded[loaded.length - 1].date < loaded[0].date).toBe(true)
  })

  it('returns an empty list for corrupt data', () => {
    const storage = memoryStorage()
    storage.setItem('press-comment-poc.history', '{not json')
    expect(loadHistory(storage)).toEqual([])
  })

  it('does not throw when storage is blocked, and still returns the list', () => {
    const blocked: KeyValueStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    const next = saveHistoryEntry(entry('2026-11-18'), blocked)
    expect(next).toHaveLength(1)
    expect(loadHistory(blocked)).toEqual([])
  })
})

describe('CSV export (WP7.3)', () => {
  it('writes a header and one row per press', () => {
    const csv = historyToCsv([entry('2026-11-18')])
    const lines = csv.split('\n')
    expect(lines[0].startsWith('date,press,overall,')).toBe(true)
    expect(lines).toHaveLength(2)
    expect(lines[1].startsWith('2026-11-18,P1,good,108,100,8,good,')).toBe(true)
  })

  it('quotes comments that contain commas or quotes', () => {
    const csv = historyToCsv([entry('2026-11-18', 'Speed is good, keep "it"')])
    expect(csv).toContain('"Speed is good, keep ""it"""')
  })

  it('writes a row for a day with no press data', () => {
    const empty: HistoryEntry = { date: '2026-11-18', savedAt: 'x', status: 'no_data_today', presses: [] }
    const lines = historyToCsv([empty]).split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[1].endsWith(',no_data_today')).toBe(true)
  })
})
