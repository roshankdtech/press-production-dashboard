import type { AppConfig, MetricDirection } from '../types/config'
import { browserStorage, type KeyValueStorage } from './settingsStore'

/**
 * Settings and configuration (WP8).
 * Edits made in the app are saved in this browser as an override of public/config.json.
 * The file itself is never changed by the app.
 */

const STORAGE_KEY = 'press-comment-poc.config'

const DIRECTIONS: MetricDirection[] = ['higher_is_better', 'lower_is_better']
const PHRASE_KEYS = [
  'speed_good',
  'speed_on_par',
  'speed_needs_attention',
  'loss_good',
  'loss_needs_attention',
  'overall_good',
  'overall_attention_present',
] as const

const NUMBER_PATHS = [
  'thresholds.speed.goodFromPercent',
  'thresholds.speed.needsAttentionBelowPercent',
  'thresholds.loss.goodAtOrBelowPercent',
  'thresholds.loss.needsAttentionAbovePercent',
  'thresholds.loss.toBeCheckedAbovePercent',
  'validation.excludeSpeedAtOrBelow',
  'validation.maxLossRatePercent',
  'averaging.minDaysForConfidentComparison',
  'commentStyle.maxShortCommentCharacters',
  'commentStyle.maxSentences',
  'api.maxRetries',
  'api.retryDelayMs',
  'api.timeoutMs',
  'watch.intervalSeconds',
] as const

const STRING_PATHS = [
  'commentStyle.tone',
  'api.defaultModel',
  'files.monthlyNamePattern',
  'files.dailyNamePattern',
  ...PHRASE_KEYS.map((key) => `fallbackPhrases.${key}`),
] as const

function getPath(source: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => {
    if (node && typeof node === 'object') return (node as Record<string, unknown>)[key]
    return undefined
  }, source)
}

/**
 * Checks a configuration object. Returns a list of problems; an empty list means it is usable.
 * Works on unknown input, so it can check a file the user imports.
 */
export function validateConfig(input: unknown): string[] {
  const errors: string[] = []

  for (const path of NUMBER_PATHS) {
    const value = getPath(input, path)
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push(`${path} must be a number`)
    }
  }
  for (const path of STRING_PATHS) {
    const value = getPath(input, path)
    if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`${path} must be text`)
    }
  }
  for (const metric of ['speed', 'loss', 'productionCount']) {
    const value = getPath(input, `metricDirections.${metric}`)
    if (!DIRECTIONS.includes(value as MetricDirection)) {
      errors.push(`metricDirections.${metric} must be higher_is_better or lower_is_better`)
    }
  }

  const mapping = getPath(input, 'pressMapping')
  if (!Array.isArray(mapping) || mapping.length === 0) {
    errors.push('pressMapping must be a non-empty list')
  } else {
    mapping.forEach((item, index) => {
      const m = item as Record<string, unknown>
      if (typeof m?.name !== 'string' || m.name.trim() === '') {
        errors.push(`pressMapping[${index}].name must be text`)
      }
      if (typeof m?.monthlyLabel !== 'string' || m.monthlyLabel.trim() === '') {
        errors.push(`pressMapping[${index}].monthlyLabel must be text`)
      }
      const daily = m?.dailyLabel
      const dailyOk =
        daily === null ||
        typeof daily === 'string' ||
        (Array.isArray(daily) && daily.every((d) => typeof d === 'string'))
      if (!dailyOk) {
        errors.push(`pressMapping[${index}].dailyLabel must be text, a list of text, or null`)
      }
    })
  }

  // Cross-checks only make sense once every number is present.
  if (errors.length > 0) return errors

  const n = (path: string) => getPath(input, path) as number
  if (n('thresholds.speed.goodFromPercent') <= n('thresholds.speed.needsAttentionBelowPercent')) {
    errors.push('Speed: the good threshold must be above the needs-attention threshold')
  }
  if (
    !(
      n('thresholds.loss.goodAtOrBelowPercent') < n('thresholds.loss.needsAttentionAbovePercent') &&
      n('thresholds.loss.needsAttentionAbovePercent') < n('thresholds.loss.toBeCheckedAbovePercent')
    )
  ) {
    errors.push('Loss: thresholds must rise in order: good, needs attention, to be checked')
  }
  if (n('validation.maxLossRatePercent') <= 0) {
    errors.push('validation.maxLossRatePercent must be greater than 0')
  }
  if (n('commentStyle.maxShortCommentCharacters') < 1) {
    errors.push('commentStyle.maxShortCommentCharacters must be at least 1')
  }
  if (n('api.timeoutMs') <= 0) {
    errors.push('api.timeoutMs must be greater than 0')
  }
  if (n('api.maxRetries') < 0 || n('api.retryDelayMs') < 0) {
    errors.push('api retries and delay cannot be negative')
  }

  return errors
}

/** Parses an imported JSON file. Returns the config only when it passes validation. */
export function parseConfigJson(text: string): { config: AppConfig | null; errors: string[] } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { config: null, errors: ['The file is not valid JSON.'] }
  }
  const errors = validateConfig(parsed)
  return errors.length === 0
    ? { config: parsed as AppConfig, errors: [] }
    : { config: null, errors }
}

/** The saved override from this browser, or null when none is saved or it is invalid. */
export function loadConfigOverride(storage: KeyValueStorage | null = browserStorage()): AppConfig | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return validateConfig(parsed).length === 0 ? (parsed as AppConfig) : null
  } catch {
    return null
  }
}

export function saveConfigOverride(config: AppConfig, storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // Storage blocked: the change lasts until reload.
  }
}

export function clearConfigOverride(storage: KeyValueStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear.
  }
}

/** True when a file name matches a pattern where "*" matches any text. Case-insensitive. */
export function matchesPattern(fileName: string, pattern: string): boolean {
  const escaped = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${escaped}$`, 'i').test(fileName)
}
