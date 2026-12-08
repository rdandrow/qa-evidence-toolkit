import type { LoadedImage } from './image'

/**
 * The slot a pasted image goes to: the active slot (the one the user last pressed), which
 * replaces its image, or else the first empty slot, preferring one with no image on the way.
 * When the only empty slots are still loading, the first of those takes it, so a second
 * paste replaces a wrong one instead of vanishing. Null when every slot holds an image, so
 * a paste never replaces an image nobody pointed at.
 */
export function pasteTarget<Id extends string>(
  active: NoInfer<Id> | null,
  slots: Record<Id, LoadedImage | null>,
  loading: readonly NoInfer<Id>[] = [],
): Id | null {
  if (active !== null) return active
  const ids = Object.keys(slots) as Id[]
  const empty = ids.filter((id) => slots[id] === null)
  return empty.find((id) => !loading.includes(id)) ?? empty[0] ?? null
}
