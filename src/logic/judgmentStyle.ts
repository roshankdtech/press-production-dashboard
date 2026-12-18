import { t } from './i18n'
import type { Judgment } from '../types/config'
import type { OverallJudgment } from './judgment'

/**
 * Label and colour classes for one judgment (WP6.2).
 * The label is always shown as text, so colour is never the only signal.
 * Labels are provisional until tone is confirmed (Q10).
 */
export interface JudgmentStyle {
  label: string
  /** Classes for the small label badge. */
  badgeClass: string
  /** Classes for the card border and background. */
  cardClass: string
}

const STYLES: Record<Judgment, Omit<JudgmentStyle, 'label'>> = {
  good: {
    badgeClass: 'bg-blue-600 text-white',
    cardClass: 'border-blue-500 bg-blue-50 text-slate-900',
  },
  on_par: {
    badgeClass: 'bg-gray-500 text-white',
    cardClass: 'border-gray-400 bg-slate-200 text-slate-900',
  },
  needs_attention: {
    badgeClass: 'bg-yellow-300 text-slate-900',
    cardClass: 'border-yellow-500 bg-yellow-50 text-slate-900',
  },
  to_be_checked: {
    badgeClass: 'bg-red-600 text-white',
    cardClass: 'border-red-500 bg-red-50 text-slate-900',
  },
  data_under_review: {
    badgeClass: 'bg-white text-gray-700 ring-1 ring-gray-400',
    cardClass: 'border-dashed border-gray-400 bg-slate-100 text-slate-900',
  },
}

export function judgmentStyle(judgment: Judgment): JudgmentStyle {
  return { ...STYLES[judgment], label: t(`judgment.${judgment}`) }
}

/** Maps the overall label onto the same styles. "Attention present" uses the attention style. */
export function overallStyle(overall: OverallJudgment): JudgmentStyle {
  const mapped: Judgment =
    overall === 'attention_present' ? 'needs_attention' : (overall as Judgment)
  return judgmentStyle(mapped)
}
