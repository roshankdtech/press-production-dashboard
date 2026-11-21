import { describe, expect, it } from 'vitest'
import config from '../public/config.json'
import type { AppConfig } from '../src/types/config'
import type { KeyValueStorage } from '../src/logic/settingsStore'
import {
  clearConfigOverride,
  loadConfigOverride,
  matchesPattern,
  parseConfigJson,
  saveConfigOverride,
  validateConfig,
} from '../src/logic/configStore'

const base = (): AppConfig => JSON.parse(JSON.stringify(config)) as AppConfig

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

describe('validateConfig (WP8)', () => {
  it('accepts the shipped default config', () => {
    expect(validateConfig(config)).toEqual([])
  })

  it('rejects a speed good threshold at or below the attention threshold', () => {
    const c = base()
    c.thresholds.speed.goodFromPercent = -5
    c.thresholds.speed.needsAttentionBelowPercent = -3
    expect(validateConfig(c).join(' ')).toMatch(/Speed/)
  })

  it('rejects loss thresholds that are out of order', () => {
    const c = base()
    c.thresholds.loss.needsAttentionAbovePercent = 30
    expect(validateConfig(c).join(' ')).toMatch(/Loss/)
  })

  it('rejects a missing or non-numeric value', () => {
    const c = base() as unknown as Record<string, unknown>
    ;(c.thresholds as Record<string, unknown>).speed = { goodFromPercent: 'three', needsAttentionBelowPercent: -3 }
    expect(validateConfig(c).some((e) => e.includes('thresholds.speed.goodFromPercent'))).toBe(true)
  })

  it('rejects an unknown metric direction', () => {
    const c = base() as unknown as { metricDirections: Record<string, string> }
    c.metricDirections.speed = 'sideways'
    expect(validateConfig(c).some((e) => e.includes('metricDirections.speed'))).toBe(true)
  })

  it('rejects empty comment tone', () => {
    const c = base()
    c.commentStyle.tone = '   '
    expect(validateConfig(c).some((e) => e.includes('commentStyle.tone'))).toBe(true)
  })

  it('handles non-object input without throwing', () => {
    expect(validateConfig(null).length).toBeGreaterThan(0)
    expect(validateConfig('text').length).toBeGreaterThan(0)
  })
})

describe('parseConfigJson (WP8.4)', () => {
  it('returns the config for valid JSON', () => {
    const result = parseConfigJson(JSON.stringify(config))
    expect(result.errors).toEqual([])
    expect(result.config?.thresholds.speed.goodFromPercent).toBe(3)
  })

  it('reports invalid JSON', () => {
    const result = parseConfigJson('{oops')
    expect(result.config).toBeNull()
    expect(result.errors[0]).toMatch(/not valid JSON/)
  })

  it('reports validation errors and returns no config', () => {
    const c = base()
    c.api.timeoutMs = 0
    const result = parseConfigJson(JSON.stringify(c))
    expect(result.config).toBeNull()
    expect(result.errors.length).toBeGreaterThan(0)
  })
})

describe('saved override (WP8)', () => {
  it('saves, loads, and clears an override', () => {
    const storage = memoryStorage()
    const c = base()
    c.thresholds.speed.goodFromPercent = 5
    saveConfigOverride(c, storage)
    expect(loadConfigOverride(storage)?.thresholds.speed.goodFromPercent).toBe(5)
    clearConfigOverride(storage)
    expect(loadConfigOverride(storage)).toBeNull()
  })

  it('ignores a stored override that no longer validates', () => {
    const storage = memoryStorage()
    storage.setItem('press-comment-poc.config', JSON.stringify({ thresholds: {} }))
    expect(loadConfigOverride(storage)).toBeNull()
  })
})

describe('matchesPattern (WP8.3)', () => {
  it('matches anything with *', () => {
    expect(matchesPattern('anything.csv', '*')).toBe(true)
  })

  it('matches a fixed part of a name, ignoring case', () => {
    expect(matchesPattern('Monthly_2026-11.CSV', '*monthly*.csv')).toBe(true)
    expect(matchesPattern('daily.xlsx', '*monthly*.csv')).toBe(false)
  })

  it('treats dots and other symbols literally', () => {
    expect(matchesPattern('results.csv', 'results.csv')).toBe(true)
    expect(matchesPattern('resultsXcsv', 'results.csv')).toBe(false)
  })
})
