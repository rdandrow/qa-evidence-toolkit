import { create } from 'zustand'
import { loadImageFile } from '../lib/image'
import { useActiveSlotStore } from './activeSlot'
import { useImageSlotsStore, type SlotId } from './imageSlots'

/**
 * Loading a file into a slot, outside the slot's card: a card unmounts whenever another tab is
 * shown, and a load on the way must still land, and a refusal still be shown, when it comes
 * back. Only clearing or removing the slot drops a load (`abandonSlotLoad`, `forgetSlot`).
 */

export const NOT_AN_IMAGE = 'That file is not an image.'
export const COULD_NOT_LOAD = 'Could not load that file as an image.'

export interface SlotErrorsState {
  /** Why the last file given to a slot was refused, shown in its card. */
  errors: Partial<Record<SlotId, string>>
  setError: (slot: SlotId, message: string | null) => void
}

export const useSlotErrorsStore = create<SlotErrorsState>((set) => ({
  errors: {},
  setError: (slot, message) =>
    set((state) => {
      if ((state.errors[slot] ?? null) === message) return state
      const errors = { ...state.errors }
      if (message === null) delete errors[slot]
      else errors[slot] = message
      return { errors }
    }),
}))

// Counts each slot's attempts (and clears), so a load that finishes after a newer one is ignored.
const attempts = new Map<SlotId, number>()
const nextAttempt = (slot: SlotId) => {
  const attempt = (attempts.get(slot) ?? 0) + 1
  attempts.set(slot, attempt)
  return attempt
}
const isLatest = (slot: SlotId, attempt: number) => attempts.get(slot) === attempt

/** Drops any load still on the way: its result is ignored, and the slot counts as free again. */
export function abandonSlotLoad(slot: SlotId) {
  nextAttempt(slot)
  useActiveSlotStore.getState().setLoading(slot, false)
}

/** Refuses a file for a slot, saying why; a load already on the way is dropped. */
export function refuseForSlot(slot: SlotId, message: string) {
  abandonSlotLoad(slot)
  useSlotErrorsStore.getState().setError(slot, message)
}

/** Loads `file` into `slot`. A newer load, a clear or a removal meanwhile wins. */
export async function loadIntoSlot(slot: SlotId, file: File) {
  if (!file.type.startsWith('image/')) {
    refuseForSlot(slot, NOT_AN_IMAGE)
    return
  }
  const attempt = nextAttempt(slot)
  const { setLoading, setActive } = useActiveSlotStore.getState()
  const { setError } = useSlotErrorsStore.getState()
  setError(slot, null)
  setLoading(slot, true)
  try {
    const loaded = await loadImageFile(file)
    if (isLatest(slot, attempt)) {
      useImageSlotsStore.getState().setSlotImage(slot, loaded)
      // This slot has had its turn: the next paste goes to the next empty slot, not over this
      // one. A failed load leaves it active, so a retry lands here.
      if (useActiveSlotStore.getState().active === slot) setActive(null)
    }
  } catch {
    if (isLatest(slot, attempt)) setError(slot, COULD_NOT_LOAD)
  } finally {
    if (isLatest(slot, attempt)) setLoading(slot, false)
  }
}

/** A slot being removed: no load lands in it, it's no longer the paste target, and its error goes. */
export function forgetSlot(slot: SlotId) {
  abandonSlotLoad(slot)
  useSlotErrorsStore.getState().setError(slot, null)
  const { active, setActive } = useActiveSlotStore.getState()
  if (active === slot) setActive(null)
}
