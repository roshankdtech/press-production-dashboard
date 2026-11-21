/** Models offered in the settings panel (WP5.2). Check IDs and pricing before release. */
export interface ModelOption {
  id: string
  label: string
  note: string
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'claude-haiku-5-5',
    label: 'Claude Haiku 5.5',
    note: 'Fastest and lowest cost. Suited to short comments.',
  },
  {
    id: 'claude-sonnet-5-5',
    label: 'Claude Sonnet 5.5',
    note: 'Balance of speed and quality.',
  },
  {
    id: 'claude-opus-5-5',
    label: 'Claude Opus 5.5',
    note: 'Highest quality. Higher cost and slower.',
  },
  {
    id: 'claude-fable-5-2',
    label: 'Claude Fable 5.2',
    note: 'Check the current cost before use.',
  },
]

export function isKnownModel(id: string): boolean {
  return MODEL_OPTIONS.some((option) => option.id === id)
}

export function modelNote(id: string): string {
  return MODEL_OPTIONS.find((option) => option.id === id)?.note ?? ''
}
