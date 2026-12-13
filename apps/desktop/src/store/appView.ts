import { create } from 'zustand'

/** The suite's modules, shown one at a time as tabs in the header. */
export type AppView = 'compare' | 'report'

export interface AppViewState {
  view: AppView
  setView: (view: AppView) => void
}

export const useAppViewStore = create<AppViewState>((set) => ({
  view: 'compare',
  setView: (view) => set((state) => (state.view === view ? state : { view })),
}))

/** The ids that tie each tab in the header to the panel it shows. */
export const tabId = (view: AppView) => `tab-${view}`
export const panelId = (view: AppView) => `panel-${view}`
