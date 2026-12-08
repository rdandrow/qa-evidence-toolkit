import type { LoadedImage } from './image'

/**
 * The slot a pasted image goes to: the active slot (the one last pressed or holding the
 * keyboard focus), which replaces its image, or else the first empty slot. Null when every
 * slot is full and none is active, so a paste never replaces an image nobody pointed at.
 */
export function pasteTarget<Id extends string>(
  active: NoInfer<Id> | null,
  slots: Record<Id, LoadedImage | null>,
): Id | null {
  if (active !== null) return active
  const ids = Object.keys(slots) as Id[]
  return ids.find((id) => slots[id] === null) ?? null
}
