// Types for public/config.json. Keep in sync with that file.

export type MetricDirection = 'higher_is_better' | 'lower_is_better'

export type MetricName = 'speed' | 'loss' | 'productionCount'

export interface SpeedThresholds {
  /** Difference (%) at or above this value is "good". */
  goodFromPercent: number
  /** Difference (%) below this value is "needs attention". */
  needsAttentionBelowPercent: number
}

export interface LossThresholds {
  /** Difference (%) at or below this value is "good" (less loss). */
  goodAtOrBelowPercent: number
  /** Difference (%) above this value is "needs attention". */
  needsAttentionAbovePercent: number
  /** Difference (%) above this value is shown as "to be checked" (red). */
  toBeCheckedAbovePercent: number
}

/**
 * Links a press name to its section in the monthly sheet and its process name in the daily file.
 * dailyLabel is one name, several names (the same press under different names), or null when the
 * daily file has no row for this press yet.
 */
export interface PressMapping {
  name: string
  monthlyLabel: string
  dailyLabel: string | string[] | null
  /** false hides the press from the screen. Default true. */
  enabled?: boolean
}

export interface AppConfig {
  schemaVersion: number
  /** Comment source. useAi false (PoC) uses fixed phrases only, and Claude is never called. */
  comments?: { useAi: boolean }
  pressMapping: PressMapping[]
  thresholds: {
    speed: SpeedThresholds
    loss: LossThresholds
  }
  metricDirections: Record<MetricName, MetricDirection>
  validation: {
    /** Speed at or below this value is excluded from judgment. */
    excludeSpeedAtOrBelow: number
    /** Loss rate above this value (%) is excluded from judgment. */
    maxLossRatePercent: number
  }
  averaging: {
    /** Fewer days than this shows a cautious-comparison warning. */
    minDaysForConfidentComparison: number
  }
  /** Warning when the results are older than this (task 4.3). */
  freshness?: { maxAgeHours: number }
  watch: {
    /** How often the watched folder is checked for changed files (seconds). */
    intervalSeconds: number
  }
  files: {
    /** Expected file name for the monthly file. "*" matches any name. Q2 confirms the real rule. */
    monthlyNamePattern: string
    /** Expected file name for today's file. "*" matches any name. */
    dailyNamePattern: string
  }
  commentStyle: {
    tone: string
    maxShortCommentCharacters: number
    maxSentences: number
  }
  api: {
    /** Model pre-selected in the settings panel. Never contains the API key. */
    defaultModel: string
    maxRetries: number
    retryDelayMs: number
    timeoutMs: number
  }
  fallbackPhrases: {
    speed_good: string
    speed_on_par: string
    speed_needs_attention: string
    loss_good: string
    loss_needs_attention: string
    overall_good: string
    overall_attention_present: string
  }
}

/** Judgment label shown on screen. Text is always shown with the color. */
export type Judgment = 'good' | 'on_par' | 'needs_attention' | 'to_be_checked' | 'data_under_review'
