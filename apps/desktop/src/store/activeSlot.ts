import { create } from 'zustand'
import type { SlotId } from './imageSlots'

export interface ActiveSlotState {
  /** The slot a paste goes to: the one last pressed or holding the keyboard focus, if any. */
  active: SlotId | null
  setActive: (slot: SlotId | null) => void
}

export const useActiveSlotStore = create<ActiveSlotState>((set) => ({
  active: null,
  setActive: (slot) => set((state) => (state.active === slot ? state : { active: slot })),
}))
