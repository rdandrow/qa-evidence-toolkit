import { create } from 'zustand'
import { DEFAULT_STYLE, type AnnotationStyle } from '../lib/annotations'
import type { Tool } from '../lib/annotationTools'

export interface AnnotationToolState {
  tool: Tool
  /** The style new annotations are drawn with. */
  style: AnnotationStyle
  setTool: (tool: Tool) => void
  setColor: (color: string) => void
  setStrokeWidth: (strokeWidth: number) => void
}

export const useAnnotationToolStore = create<AnnotationToolState>((set) => ({
  tool: 'select',
  style: DEFAULT_STYLE,
  setTool: (tool) => set((state) => (state.tool === tool ? state : { tool })),
  setColor: (color) =>
    set((state) => (state.style.color === color ? state : { style: { ...state.style, color } })),
  setStrokeWidth: (strokeWidth) =>
    set((state) =>
      state.style.strokeWidth === strokeWidth ? state : { style: { ...state.style, strokeWidth } },
    ),
}))
