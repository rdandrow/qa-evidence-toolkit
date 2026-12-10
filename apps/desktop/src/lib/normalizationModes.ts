import type { NormalizationMode } from './layout'

/** Every normalization mode, by the name the user chooses it by. */
export const NORMALIZATION_MODES: readonly { value: NormalizationMode; label: string }[] = [
  { value: 'match-height', label: 'Match height' },
  { value: 'match-width', label: 'Match width' },
  { value: 'fit', label: 'Fit (letterbox)' },
  { value: 'stretch', label: 'Stretch' },
]
