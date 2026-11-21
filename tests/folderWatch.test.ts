import { describe, expect, it } from 'vitest'
import { latestFromList, latestMatchingFile, type DirHandleLike, type EntryHandle } from '../src/logic/folderWatch'

function fakeDir(entries: { name: string; modified: number; kind?: 'file' | 'directory' }[]): DirHandleLike {
  const handles: EntryHandle[] = entries.map((e) => ({
    kind: e.kind ?? 'file',
    name: e.name,
    getFile: async () => new File(['x'], e.name, { lastModified: e.modified }),
  }))
  return {
    name: 'data',
    async *values() {
      for (const h of handles) yield h
    },
  }
}

describe('latestMatchingFile (WP6.7)', () => {
  it('returns the newest file whose name matches', async () => {
    const dir = fakeDir([
      { name: 'Monthly data.csv', modified: 100 },
      { name: 'Monthly data (copy).csv', modified: 300 },
      { name: 'Daily data.CSV', modified: 500 },
    ])
    const file = await latestMatchingFile(dir, '*monthly*.*')
    expect(file?.name).toBe('Monthly data (copy).csv')
  })

  it('matches case-insensitively', async () => {
    const dir = fakeDir([{ name: 'Daily data.CSV', modified: 1 }])
    expect((await latestMatchingFile(dir, '*daily*.*'))?.name).toBe('Daily data.CSV')
  })

  it('returns null when nothing matches', async () => {
    const dir = fakeDir([{ name: 'notes.txt', modified: 1 }])
    expect(await latestMatchingFile(dir, '*daily*.*')).toBeNull()
  })

  it('ignores folders', async () => {
    const dir = fakeDir([{ name: 'daily archive', modified: 9, kind: 'directory' }])
    expect(await latestMatchingFile(dir, '*daily*')).toBeNull()
  })
})

describe('latestFromList (fallback folder choice)', () => {
  it('picks the newest matching file from a list', () => {
    const files = [
      new File(['a'], 'Monthly data.csv', { lastModified: 100 }),
      new File(['b'], 'Monthly data (2).csv', { lastModified: 200 }),
      new File(['c'], 'Daily data.CSV', { lastModified: 300 }),
    ]
    expect(latestFromList(files, '*monthly*.*')?.name).toBe('Monthly data (2).csv')
    expect(latestFromList(files, '*daily*.*')?.name).toBe('Daily data.CSV')
    expect(latestFromList(files, '*nothing*')).toBeNull()
  })
})
