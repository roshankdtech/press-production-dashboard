import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import type { PressMapping } from '../types/config'
import type { DailyRecord } from '../types/records'
import {
  detectLayout,
  monthOfSheet,
  parseDailySheet,
  parseMonthlySheet,
  toMinutes,
  type Cell,
  type Layout,
  type Rows,
} from './sheetFormats'

/**
 * File import (WP2).
 * Three layouts are recognised:
 * - the wide monthly sheet (press sections, days across columns),
 * - the daily process file (Japanese headers, no date column),
 * - a simple table with date, press, speed, loss columns (the generic layout).
 */

/** Monthly goal (予算) for one press, from the monthly sheet. */
export interface PressGoal {
  press: string
  speed: number | null
  loss: number | null
}

export interface ImportResult {
  fileName: string
  /** Which layout the file was read as. Used to tell monthly and today's files apart. */
  kind?: Layout
  records: DailyRecord[]
  /** Monthly goals (予算) per press. Only set for monthly sheets. */
  goals?: PressGoal[]
  /** Problems found while reading. Rows with problems are skipped. */
  errors: string[]
}

export interface ParseOptions {
  /** Maps monthly section names and daily process names to press names (config.json). */
  pressMapping: PressMapping[]
  /** Date for the daily file, which has no date column. YYYY-MM-DD. */
  /** Date for the daily file's rows. Null means use the date the file was saved (any date works). */
  dailyDate: string | null
}

type Field = 'date' | 'press' | 'speed' | 'lossRatePercent' | 'productionCount' | 'operatingMinutes'

const COLUMN_ALIASES: Record<Field, string[]> = {
  date: ['date', 'day', '日付'],
  press: ['press', 'press name', 'press no', 'machine', '号機'],
  speed: ['speed', 'production speed', 'スピード'],
  lossRatePercent: ['loss rate', 'loss', 'loss %', 'ロス率', 'ロス'],
  productionCount: ['production count', 'count', 'quantity', '生産数'],
  operatingMinutes: ['operating time', 'operating minutes', '運転時間', '稼働時間'],
}

const REQUIRED: Field[] = ['date', 'press', 'speed', 'lossRatePercent']

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[_\s]+/g, ' ')
}

/** Finds the column name in the file for each field, or undefined when missing. */
export function findColumns(headers: string[]): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {}
  const normalized = new Map(headers.map((h) => [normalizeHeader(h), h]))
  for (const field of Object.keys(COLUMN_ALIASES) as Field[]) {
    for (const alias of COLUMN_ALIASES[field]) {
      const original = normalized.get(normalizeHeader(alias))
      if (original !== undefined) {
        found[field] = original
        break
      }
    }
  }
  return found
}

/**
 * Turns a date cell into YYYY-MM-DD.
 * Accepts 2026-11-18, 2026/11/18, 2026.11.18, and Excel serial numbers.
 */
export function normalizeDate(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel serial date: days since 1899-12-30.
    const ms = (value - 25569) * 86400 * 1000
    const date = new Date(ms)
    return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
  }
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
  if (!match) return null
  const [, y, m, d] = match
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const text = typeof value === 'string' ? value.replace(/,/g, '').trim() : value
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

/**
 * Converts parsed rows into records. Rows with a missing date or press are skipped.
 * If the same press and date appear twice, the later row wins (requirements 4.2).
 */
export function recordsFromRows(
  rows: Record<string, unknown>[],
  fileName: string,
): ImportResult {
  const errors: string[] = []
  if (rows.length === 0) {
    return { fileName, records: [], errors: ['The file has no data rows.'] }
  }

  const columns = findColumns(Object.keys(rows[0]))
  const missing = REQUIRED.filter((field) => columns[field] === undefined)
  if (missing.length > 0) {
    return {
      fileName,
      records: [],
      errors: [`Missing column(s): ${missing.join(', ')}`],
    }
  }

  const byKey = new Map<string, DailyRecord>()
  rows.forEach((row, index) => {
    const date = normalizeDate(row[columns.date!])
    const press = String(row[columns.press!] ?? '').trim()
    if (date === null || press === '') {
      errors.push(`Row ${index + 2}: date or press is missing or invalid; row skipped.`)
      return
    }
    const record: DailyRecord = {
      date,
      press,
      speed: toNumber(row[columns.speed!]),
      lossRatePercent: toNumber(row[columns.lossRatePercent!]),
      productionCount: columns.productionCount ? toNumber(row[columns.productionCount]) : null,
      operatingMinutes: columns.operatingMinutes
        ? toMinutes(row[columns.operatingMinutes] as Cell)
        : null,
    }
    byKey.set(`${press}|${date}`, record)
  })

  return { fileName, records: [...byKey.values()], errors }
}

/** Decodes file bytes: UTF-8 first, then Shift_JIS (common in Japanese business systems). */
function decodeText(buffer: ArrayBuffer): string {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    text = new TextDecoder('shift_jis').decode(buffer)
  }
  return text.replace(/^﻿/, '')
}

/** Turns rows (first row = header) into objects for the generic layout. */
function rowsToObjects(rows: Rows): Record<string, unknown>[] {
  if (rows.length === 0) return []
  const headers = rows[0].map((c) => String(c ?? '').trim())
  return rows
    .slice(1)
    .filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''))
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? null])))
}

/**
 * The workbook sheet for the current month (for example 2026-12). A monthly workbook may hold
 * one sheet per month. If no sheet is for the current month, the last sheet is used, since
 * that is the latest month in the file.
 */
/**
 * The monthly sheet to use: the sheet with the latest month in the workbook (for example "2026.12"),
 * not the sheet whose name is last. Falls back to the last sheet when no sheet has a month.
 */
/**
 * Picks the month sheet to read: the latest month that has readable press data.
 * Template sheets for future months (no press rows yet) are skipped.
 */
export function pickSheet(workbook: XLSX.WorkBook, mapping: PressMapping[]): string | null {
  const candidates: { name: string; month: string; rows: Cell[][] }[] = []
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name]
    if (!sheet) continue
    const rows = XLSX.utils.sheet_to_json<Cell[]>(sheet, { header: 1, defval: null, raw: true })
    const month = monthOfSheet(rows)
    if (month !== null) candidates.push({ name, month, rows })
  }
  candidates.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
  for (const c of candidates) {
    if (parseMonthlySheet(c.rows, mapping, '').records.length > 0) return c.name
  }
  return workbook.SheetNames[workbook.SheetNames.length - 1] ?? null
}

/** Reads a CSV or Excel file selected by the user, detecting its layout. */
export async function parseFile(file: File, options: ParseOptions): Promise<ImportResult> {
  const name = file.name.toLowerCase()
  try {
    let rows: Rows
    if (name.endsWith('.csv')) {
      const text = decodeText(await file.arrayBuffer())
      rows = (Papa.parse<string[]>(text, { header: false, skipEmptyLines: false }).data ?? []) as Rows
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      const sheetName = pickSheet(workbook, options.pressMapping)
      const sheet = sheetName ? workbook.Sheets[sheetName] : undefined
      if (!sheet) {
        return { fileName: file.name, records: [], errors: ['The workbook has no sheets.'] }
      }
      rows = XLSX.utils.sheet_to_json<Cell[]>(sheet, { header: 1, defval: null, raw: true })
    } else {
      return {
        fileName: file.name,
        records: [],
        errors: ['Unsupported file type. Use .csv, .xlsx, or .xls.'],
      }
    }

    const layout = detectLayout(rows)
    switch (layout) {
      case 'monthly':
        return { ...parseMonthlySheet(rows, options.pressMapping, file.name), kind: layout }
      case 'daily':
        return {
          ...parseDailySheet(rows, options.pressMapping, options.dailyDate ?? dateFromFile(file), file.name),
          kind: layout,
        }
      default:
        return { ...recordsFromRows(rowsToObjects(rows), file.name), kind: layout }
    }
  } catch (error) {
    return {
      fileName: file.name,
      records: [],
      errors: [`Could not read the file: ${String(error)}`],
    }
  }
}

/** Combines monthly and today's records. Today's file wins for the same press and date. */
export function mergeRecords(monthly: DailyRecord[], today: DailyRecord[]): DailyRecord[] {
  const byKey = new Map<string, DailyRecord>()
  for (const record of [...monthly, ...today]) {
    byKey.set(`${record.press}|${record.date}`, record)
  }
  return [...byKey.values()]
}

/** A loaded file together with its modified time (ms since epoch). */
export interface LoadedFile {
  result: ImportResult
  modified: number
}

/**
 * WP2.5: picks the latest version when several files are loaded.
 * The newest modified time wins; ties go to the name that sorts last.
 */
export function pickLatest(files: LoadedFile[]): LoadedFile | null {
  if (files.length === 0) return null
  return [...files].sort((a, b) => {
    if (b.modified !== a.modified) return b.modified - a.modified
    return b.result.fileName < a.result.fileName ? -1 : b.result.fileName > a.result.fileName ? 1 : 0
  })[0]
}

/** Latest date in a set of records, or null when there are none. */
/** Local date (YYYY-MM-DD) of when the file was last saved. */
export function dateFromFile(file: File): string {
  const d = new Date(file.lastModified)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function latestDate(records: DailyRecord[]): string | null {
  if (records.length === 0) return null
  return records.reduce((latest, r) => (r.date > latest ? r.date : latest), records[0].date)
}
