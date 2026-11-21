import { parseFile, type ImportResult, type ParseOptions } from './importFile'

/**
 * Chooses the monthly and today's files from any set of files, using their contents (WP2.5, WP6.7).
 * File names are not used. Each file is read and its layout decides its role:
 * - a monthly sheet (press sections with days across) is a monthly file,
 * - a daily process file (平均速度 header) is today's file.
 * When several files have the same role, the one with the newest modified date is used.
 */

export interface ChosenFile {
  file: File
  result: ImportResult
}

export interface FolderChoice {
  monthly: ChosenFile | null
  daily: ChosenFile | null
  /** How many files were read as a monthly sheet. */
  monthlyCount: number
  /** How many files were read as a daily file. */
  dailyCount: number
}

/** Cache of parsed files, keyed by name, size, and modified time. Avoids re-reading every check. */
export type ParseCache = Map<string, ImportResult>

const SUPPORTED = /\.(csv|xlsx|xls)$/i

function latest(list: ChosenFile[]): ChosenFile | null {
  if (list.length === 0) return null
  return [...list].sort((a, b) => {
    if (b.file.lastModified !== a.file.lastModified) return b.file.lastModified - a.file.lastModified
    return a.file.name < b.file.name ? 1 : a.file.name > b.file.name ? -1 : 0
  })[0]
}

export async function chooseFolderFiles(
  files: File[],
  options: ParseOptions,
  cache: ParseCache,
): Promise<FolderChoice> {
  const parsed: ChosenFile[] = []
  for (const file of files) {
    if (!SUPPORTED.test(file.name)) continue
    const key = `${file.name}|${file.size}|${file.lastModified}`
    let result = cache.get(key)
    if (!result) {
      result = await parseFile(file, options)
      cache.set(key, result)
    }
    parsed.push({ file, result })
  }

  const monthlyList = parsed.filter(
    (p) => p.result.kind === 'monthly' || (p.result.kind === 'generic' && p.result.records.length > 0),
  )
  const dailyList = parsed.filter((p) => p.result.kind === 'daily')

  return {
    monthly: latest(monthlyList),
    daily: latest(dailyList),
    monthlyCount: monthlyList.length,
    dailyCount: dailyList.length,
  }
}
