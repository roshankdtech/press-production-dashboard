/** Formats a metric value with one decimal place. Null shows a dash. */
export function formatValue(value: number | null): string {
  return value === null ? '—' : value.toFixed(1)
}

/**
 * Formats a relative difference as ▲ (up or equal) or ▼ (down), with one decimal and %.
 * Null shows a dash.
 */
export function formatDiff(diffPercent: number | null): string {
  if (diffPercent === null) return '—'
  const arrow = diffPercent >= 0 ? '▲' : '▼'
  return `${arrow} ${Math.abs(diffPercent).toFixed(1)}%`
}
