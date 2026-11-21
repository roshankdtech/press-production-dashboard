import { describe, expect, it } from 'vitest'
import { chooseFolderFiles, type ParseCache } from '../src/logic/folderFiles'

const options = {
  pressMapping: [{ name: '2号機', monthlyLabel: '2号機', dailyLabel: 'FFG2号' }],
  dailyDate: '2026-11-20',
}

const DAILY = 'CD,工程,LOT数,通し数,製造数,平米,工数,平均速度,遅れ,ﾛｽ数,ﾛｽ率\n21,FFG2号,142,42390,41832,21149,10:59,168.9,02:53,558,1.3\n'
const SIMPLE = 'date,press,speed,loss\n2026-11-19,2号機,100,1.2\n'

function csv(name: string, text: string, modified: number): File {
  return new File([text], name, { lastModified: modified })
}

describe('chooseFolderFiles (names do not matter, content and date do)', () => {
  it('finds the daily file by its content, whatever its name', async () => {
    const files = [csv('report_final.csv', DAILY, 100), csv('xyz.csv', SIMPLE, 50)]
    const choice = await chooseFolderFiles(files, options, new Map() as ParseCache)
    expect(choice.daily?.file.name).toBe('report_final.csv')
    expect(choice.dailyCount).toBe(1)
  })

  it('picks the newest file when several have the same role', async () => {
    const files = [
      csv('old.csv', SIMPLE, 100),
      csv('new.csv', SIMPLE, 300),
      csv('mid.csv', SIMPLE, 200),
    ]
    const choice = await chooseFolderFiles(files, options, new Map() as ParseCache)
    expect(choice.monthly?.file.name).toBe('new.csv')
    expect(choice.monthlyCount).toBe(3)
  })

  it('returns no daily file when none has the daily layout', async () => {
    const choice = await chooseFolderFiles([csv('a.csv', SIMPLE, 1)], options, new Map() as ParseCache)
    expect(choice.daily).toBeNull()
    expect(choice.monthly?.file.name).toBe('a.csv')
  })

  it('ignores files that are not spreadsheets', async () => {
    const choice = await chooseFolderFiles(
      [csv('notes.txt', SIMPLE, 999), csv('data.csv', SIMPLE, 1)],
      options,
      new Map() as ParseCache,
    )
    expect(choice.monthly?.file.name).toBe('data.csv')
  })

  it('reuses parsed results from the cache', async () => {
    const cache: ParseCache = new Map()
    const file = csv('data.csv', SIMPLE, 1)
    await chooseFolderFiles([file], options, cache)
    expect(cache.size).toBe(1)
    await chooseFolderFiles([file], options, cache)
    expect(cache.size).toBe(1)
  })
})
