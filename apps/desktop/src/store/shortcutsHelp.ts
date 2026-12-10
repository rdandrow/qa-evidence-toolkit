import { create } from 'zustand'

/** Whether the shortcuts panel is open. The canvas shortcuts pause while it is. */
export interface ShortcutsHelpState {
  open: boolean
  setOpen: (open: boolean) => void
}

export const useShortcutsHelpStore = create<ShortcutsHelpState>((set) => ({
  open: false,
  setOpen: (open) => set((state) => (state.open === open ? state : { open })),
}))
