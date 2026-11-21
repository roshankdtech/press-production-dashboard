import { matchesPattern } from './configStore'

/**
 * Folder watching (WP6.7).
 * Uses the browser's folder picker (Chrome and Edge). The app reads the folder every
 * interval and reloads a file when its modified time changes.
 */

/** The parts of a file-system entry the app uses. Matches the browser's handle objects. */
export interface EntryHandle {
  kind: 'file' | 'directory'
  name: string
  getFile?: () => Promise<File>
  /** Present on subfolders, so their files can be read too. */
  values?: () => AsyncIterable<EntryHandle>
}

/** The parts of a folder handle the app uses. */
export interface DirHandleLike {
  name: string
  values(): AsyncIterable<EntryHandle>
}

type PickerWindow = { showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<DirHandleLike> }

export function isFolderWatchSupported(): boolean {
  return typeof (window as unknown as PickerWindow).showDirectoryPicker === 'function'
}

/** Opens the folder picker. Returns null when unsupported or cancelled. */
export async function pickFolder(): Promise<DirHandleLike | null> {
  const picker = (window as unknown as PickerWindow).showDirectoryPicker
  if (!picker) return null
  try {
    return await picker({ mode: 'read' })
  } catch (error) {
    // The user closing the picker is not an error to show.
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}

/**
 * The newest file in a folder whose name matches the pattern, or null when none match.
 * "Newest" means the latest modified time.
 */
export async function latestMatchingFile(dir: DirHandleLike, pattern: string): Promise<File | null> {
  let best: File | null = null
  for await (const entry of dir.values()) {
    if (entry.kind !== 'file' || !entry.getFile) continue
    if (!matchesPattern(entry.name, pattern)) continue
    const file = await entry.getFile()
    if (best === null || file.lastModified > best.lastModified) {
      best = file
    }
  }
  return best
}

/** Every file in the folder and its subfolders. */
export async function listFiles(dir: DirHandleLike | EntryHandle): Promise<File[]> {
  const files: File[] = []
  if (!dir.values) return files
  for await (const entry of dir.values()) {
    if (entry.kind === 'file' && entry.getFile) {
      files.push(await entry.getFile())
    } else if (entry.kind === 'directory' && entry.values) {
      files.push(...(await listFiles(entry)))
    }
  }
  return files
}

/**
 * The newest file in a list whose name matches the pattern. Used when the browser
 * can't watch a folder and the user picks one folder at a time.
 */
export function latestFromList(files: File[], pattern: string): File | null {
  let best: File | null = null
  for (const file of files) {
    if (!matchesPattern(file.name, pattern)) continue
    if (best === null || file.lastModified > best.lastModified) best = file
  }
  return best
}
