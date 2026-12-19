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
    badgeClass: 'bg-blue-500 text-white',
    cardClass: 'border-blue-400 bg-blue-950 text-blue-50',
  },
  on_par: {
    badgeClass: 'bg-slate-500 text-white',
    cardClass: 'border-slate-400 bg-slate-800 text-slate-100',
  },
  needs_attention: {
    badgeClass: 'bg-yellow-400 text-slate-900',
    cardClass: 'border-yellow-400 bg-yellow-950 text-yellow-50',
  },
  to_be_checked: {
    badgeClass: 'bg-red-500 text-white',
    cardClass: 'border-red-400 bg-red-950 text-red-50',
  },
  data_under_review: {
    badgeClass: 'bg-slate-700 text-slate-100 ring-1 ring-slate-400',
    cardClass: 'border-dashed border-slate-400 bg-slate-900 text-slate-200',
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
