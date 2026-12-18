/**
 * Task 3.7: the output part.
 *
 * Writes two files into the output folder:
 * - results.json: today's results, read by the dashboard page (task 4.1).
 * - history.csv: one row per press per day. Running again for the same day replaces that day's rows,
 *   so a rerun never counts the same data twice.
 *
 * Both files are written to a temporary name first, then renamed, so the dashboard never reads a half-written file.
 */
import { readFile, rename, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { DashboardView } from '../src/logic/dashboard'
import { entryFromView, historyToCsv } from '../src/logic/historyStore'

export interface OutputResult {
  resultsPath: string
  historyPath: string
  rowsWritten: number
}

async function writeAtomic(path: string, text: string): Promise<void> {
  const temp = `${path}.tmp`
  await writeFile(temp, text, 'utf8')
  await rename(temp, path)
}

/** Results for the dashboard page. */
function resultsJson(view: DashboardView, savedAt: string): string {
  const body = {
    updatedAt: savedAt,
    reportDate: view.date,
    status: view.status,
    presses: view.presses.map((p) => ({
      press: p.judgment.press,
      hasTodayData: p.judgment.hasTodayData,
      overall: p.judgment.overall,
      cautious: p.judgment.cautious,
      speed: {
        today: p.judgment.speed.today,
        average: p.judgment.speed.average,
        diffPercent: p.judgment.speed.diffPercent,
        judgment: p.judgment.speed.judgment,
      },
      loss: {
        today: p.judgment.loss.today,
        average: p.judgment.loss.average,
        diffPercent: p.judgment.loss.diffPercent,
        judgment: p.judgment.loss.judgment,
      },
      comment: p.mainComment,
    })),
  }
  return `${JSON.stringify(body, null, 2)}\n`
}

/** Adds this day's rows to the history CSV, replacing any rows already there for the same date. */
async function updateHistory(path: string, view: DashboardView, savedAt: string): Promise<number> {
  const header = historyToCsv([]).split('\n')[0]
  const newRows = historyToCsv([entryFromView(view, savedAt)]).split('\n').slice(1).filter((line) => line !== '')

  let kept: string[] = []
  try {
    const existing = (await readFile(path, 'utf8')).split('\n').filter((line) => line !== '')
    // The first column is the date. Keep rows for other dates only.
    kept = existing.slice(1).filter((line) => !line.startsWith(`${view.date},`))
  } catch {
    // No history yet: start a new file.
  }

  const text = [header, ...kept, ...newRows].join('\n') + '\n'
  await writeAtomic(path, text)
  return newRows.length
}

export async function writeOutputs(view: DashboardView, outDir: string, savedAt: string): Promise<OutputResult> {
  await mkdir(outDir, { recursive: true })
  const resultsPath = join(outDir, 'results.json')
  const historyPath = join(outDir, 'history.csv')

  await writeAtomic(resultsPath, resultsJson(view, savedAt))
  const rowsWritten = await updateHistory(historyPath, view, savedAt)
  return { resultsPath, historyPath, rowsWritten }
}
