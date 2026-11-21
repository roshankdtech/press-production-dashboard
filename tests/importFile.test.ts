import { describe, expect, it } from 'vitest'
import {
  latestDate,
  mergeRecords,
  normalizeDate,
  parseFile,
  pickLatest,
  recordsFromRows,
} from '../src/logic/importFile'

describe('normalizeDate', () => {
  it('accepts common separators and pads the month and day', () => {
    expect(normalizeDate('2026-11-18')).toBe('2026-11-18')
    expect(normalizeDate('2026/1/5')).toBe('2026-01-05')
    expect(normalizeDate('2026.11.18')).toBe('2026-11-18')
  })

  it('converts Excel serial dates', () => {
    // 45658 is 2025-01-01 in Excel's 1900 date system, so 46000 is 2025-12-09.
    expect(normalizeDate(45658)).toBe('2025-01-01')
    expect(normalizeDate(46000)).toBe('2025-12-09')
  })

  it('rejects other text', () => {
    expect(normalizeDate('18 Nov')).toBeNull()
    expect(normalizeDate(null)).toBeNull()
  })
})

describe('recordsFromRows', () => {
  it('matches column names regardless of case, spaces, and underscores', () => {
    const rows = [{ Date: '2026-11-01', Press: 'P1', 'Production Speed': '100', 'loss_rate': '5', Count: '900' }]
    const result = recordsFromRows(rows, 'a.csv')
    expect(result.errors).toEqual([])
    expect(result.records).toEqual([
      {
        date: '2026-11-01',
        press: 'P1',
        speed: 100,
        lossRatePercent: 5,
        productionCount: 900,
        operatingMinutes: null,
      },
    ])
  })

  it('reports missing required columns and returns no records', () => {
    const result = recordsFromRows([{ Date: '2026-11-01', Press: 'P1' }], 'a.csv')
    expect(result.records).toEqual([])
    expect(result.errors[0]).toMatch(/speed/)
  })

  it('skips rows with a bad date and keeps the rest', () => {
    const rows = [
      { date: 'bad', press: 'P1', speed: '100', loss: '5' },
      { date: '2026-11-02', press: 'P1', speed: '101', loss: '5' },
    ]
    const result = recordsFromRows(rows, 'a.csv')
    expect(result.records).toHaveLength(1)
    expect(result.errors).toHaveLength(1)
  })

  it('keeps only the last row when a press and date repeat (no double counting)', () => {
    const rows = [
      { date: '2026-11-01', press: 'P1', speed: '100', loss: '5' },
      { date: '2026-11-01', press: 'P1', speed: '120', loss: '4' },
    ]
    const result = recordsFromRows(rows, 'a.csv')
    expect(result.records).toHaveLength(1)
    expect(result.records[0].speed).toBe(120)
  })

  it('treats empty numeric cells as missing', () => {
    const result = recordsFromRows([{ date: '2026-11-01', press: 'P1', speed: '', loss: '5' }], 'a.csv')
    expect(result.records[0].speed).toBeNull()
  })
})

describe('parseFile', () => {
  it('reads a CSV file', async () => {
    const csv = 'date,press,speed,loss\n2026-11-01,P1,100,5\n2026-11-02,P1,102,4.5\n'
    const file = new File([csv], 'monthly.csv', { type: 'text/csv' })
    const result = await parseFile(file, { pressMapping: [], dailyDate: '2026-11-20' })
    expect(result.errors).toEqual([])
    expect(result.records).toHaveLength(2)
  })

  it('rejects unsupported file types', async () => {
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' })
    const result = await parseFile(file, { pressMapping: [], dailyDate: '2026-11-20' })
    expect(result.records).toEqual([])
    expect(result.errors[0]).toMatch(/Unsupported/)
  })
})

describe('mergeRecords and latestDate', () => {
  const monthly = [
    { date: '2026-11-01', press: 'P1', speed: 100, lossRatePercent: 5, productionCount: null },
    { date: '2026-11-18', press: 'P1', speed: 999, lossRatePercent: 5, productionCount: null },
  ]
  const today = [{ date: '2026-11-18', press: 'P1', speed: 108, lossRatePercent: 3.5, productionCount: null }]

  it('lets today\'s file replace the same press and date in the monthly file', () => {
    const merged = mergeRecords(monthly, today)
    expect(merged).toHaveLength(2)
    expect(merged.find((r) => r.date === '2026-11-18')?.speed).toBe(108)
  })

  it('finds the latest date', () => {
    expect(latestDate(monthly)).toBe('2026-11-18')
    expect(latestDate([])).toBeNull()
  })
})

describe('pickLatest (WP2.5)', () => {
  const entry = (name: string, modified: number) => ({
    result: { fileName: name, records: [], errors: [] },
    modified,
  })

  it('returns null when there are no files', () => {
    expect(pickLatest([])).toBeNull()
  })

  it('picks the file with the newest modified time', () => {
    const latest = pickLatest([entry('old.csv', 100), entry('new.csv', 300), entry('mid.csv', 200)])
    expect(latest?.result.fileName).toBe('new.csv')
  })

  it('breaks ties by file name', () => {
    const latest = pickLatest([entry('a.csv', 100), entry('b.csv', 100)])
    expect(latest?.result.fileName).toBe('b.csv')
  })
})
