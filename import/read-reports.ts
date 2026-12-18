/**
 * Task 3.5: reads the two report files from the shared folder.
 *
 * Usage:
 *   npx tsx import/read-reports.ts /mnt/prod [YYYY-MM-DD] [outputFolder]
 *
 * It expects these exact file names in the folder:
 *   ProdDaily.csv    (daily process report from answer)
 *   ProdMonthly.csv  (monthly report from answer)
 *
 * It reads both files with the same parser the dashboard uses, and prints a summary.
 * It does not change the files, and it does not write results yet (tasks 3.6 and 3.7).
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseFile, type ImportResult } from '../src/logic/importFile'
import type { AppConfig } from '../src/types/config'
import { calculate } from './calculate'
import { writeOutputs } from './output'

const DAILY_NAME = 'ProdDaily.csv'
const MONTHLY_NAME = 'ProdMonthly.csv'

async function loadFile(folder: string, name: string, options: { pressMapping: unknown[]; dailyDate: string }): Promise<ImportResult | null> {
  const path = join(folder, name)
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch {
    console.error(`MISSING: ${path}`)
    return null
  }
  const file = new File([bytes], name)
  // Cast: the parser's option type comes from the dashboard's configuration.
  return parseFile(file, options as Parameters<typeof parseFile>[1])
}

function todayIso(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function summarize(label: string, result: ImportResult): void {
  const presses = [...new Set(result.records.map((r) => r.press))].sort()
  const dates = result.records.map((r) => r.date).sort()
  console.log(`\n${label}: ${result.fileName}`)
  console.log(`  layout:   ${result.kind ?? 'unknown'}`)
  console.log(`  rows:     ${result.records.length}`)
  console.log(`  presses:  ${presses.join(', ') || 'none'}`)
  console.log(`  dates:    ${dates[0] ?? '-'} to ${dates[dates.length - 1] ?? '-'}`)
  if (result.errors.length > 0) {
    console.log(`  messages:`)
    for (const e of result.errors.slice(0, 5)) console.log(`    - ${e}`)
    if (result.errors.length > 5) console.log(`    - and ${result.errors.length - 5} more`)
  }
}

async function main(): Promise<void> {
  const folder = process.argv[2]
  if (!folder) {
    console.error('Usage: npx tsx import/read-reports.ts <folder>')
    process.exit(2)
  }

  const config = JSON.parse(await readFile(join(import.meta.dirname, '..', 'public', 'config.json'), 'utf8'))
  // The daily file has no date. Use today's date, unless a date is given (YYYY-MM-DD) for testing.
  const reportDate = process.argv[3] || todayIso()
  const options = { pressMapping: config.pressMapping.filter((m: { enabled?: boolean }) => m.enabled !== false), dailyDate: reportDate }

  const daily = await loadFile(folder, DAILY_NAME, options)
  const monthly = await loadFile(folder, MONTHLY_NAME, options)

  if (daily) summarize('Daily report', daily)
  if (monthly) summarize('Monthly report', monthly)

  const ok = daily !== null && monthly !== null && daily.records.length > 0 && monthly.records.length > 0
  console.log(ok ? '\nRESULT: both files read.' : '\nRESULT: not complete. See the messages above.')
  if (ok && daily && monthly) {
    // Task 3.6: the same calculation as the dashboard.
    const view = await calculate({ monthly: monthly.records, daily: daily.records, fallbackDate: reportDate }, config as AppConfig)
    console.log(`\nCalculated for ${view.date} (status: ${view.status})`)
    for (const p of view.presses) {
      const j = p.judgment
      console.log(`  ${j.press}: overall ${j.overall}`)
      console.log(`    speed: today ${j.speed.today} | avg ${j.speed.average?.toFixed(1)} | diff ${j.speed.diffPercent?.toFixed(1)}% | ${j.speed.judgment}`)
      console.log(`    loss:  today ${j.loss.today} | avg ${j.loss.average?.toFixed(2)} | diff ${j.loss.diffPercent?.toFixed(1)}% | ${j.loss.judgment}`)
      console.log(`    comment: ${p.mainComment ?? '-'}`)
    }
    // Task 3.7: write results.json and the history CSV.
    const outDir = process.argv[4] ?? join(import.meta.dirname, '..', 'out')
    const savedAt = new Date().toISOString()
    const out = await writeOutputs(view, outDir, savedAt)
    console.log(`\nWritten: ${out.resultsPath}`)
    console.log(`Written: ${out.historyPath} (${out.rowsWritten} rows for ${view.date})`)
  }
  process.exit(ok ? 0 : 1)
}

main().catch((error) => {
  console.error('ERROR:', error)
  process.exit(1)
})
