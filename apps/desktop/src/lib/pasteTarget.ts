import type { LoadedImage } from './image'

/**
 * The slot a pasted image goes to: the active slot (the one the user last pressed), which
 * replaces its image, or else the first slot that is empty and has no image on the way.
 * Null when there is none, so a paste never replaces an image nobody pointed at.
 */
export function pasteTarget<Id extends string>(
  active: NoInfer<Id> | null,
  slots: Record<Id, LoadedImage | null>,
  loading: readonly NoInfer<Id>[] = [],
): Id | null {
  if (active !== null) return active
  const ids = Object.keys(slots) as Id[]
  return ids.find((id) => slots[id] === null && !loading.includes(id)) ?? null
}
