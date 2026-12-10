import { create } from 'zustand'
import type { SlotId } from './imageSlots'

/** Why an export can't be made yet. The message goes once the last image is in (`useStrayIntake`). */
export const STILL_LOADING = 'An image is still loading'

/** Where a pasted image goes (see `pasteTarget`). */
export interface ActiveSlotState {
  /** The slot the user last pressed, if any: a paste replaces its image. */
  active: SlotId | null
  /** Slots with an image on the way, which a paste must not treat as empty. */
  loading: SlotId[]
  setActive: (slot: SlotId | null) => void
  setLoading: (slot: SlotId, loading: boolean) => void
}

export const useActiveSlotStore = create<ActiveSlotState>((set) => ({
  active: null,
  loading: [],
  setActive: (slot) => set((state) => (state.active === slot ? state : { active: slot })),
  setLoading: (slot, loading) =>
    set((state) => {
      if (state.loading.includes(slot) === loading) return state
      return { loading: loading ? [...state.loading, slot] : state.loading.filter((s) => s !== slot) }
    }),
}))
