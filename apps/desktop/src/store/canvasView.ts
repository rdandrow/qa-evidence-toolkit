import { create } from 'zustand'

export interface CanvasViewState {
  /**
   * How the canvas is displayed: screen pixels per canvas pixel (1 = full size). The canvas
   * keeps its native resolution; tools use this to make sizes chosen on screen (stroke
   * width, marker and text size) look as chosen.
   */
  scale: number
  setScale: (scale: number) => void
}

export const useCanvasViewStore = create<CanvasViewState>((set) => ({
  scale: 1,
  setScale: (scale) => set((state) => (state.scale === scale ? state : { scale })),
}))
