import { create } from 'zustand'
import { loadedSlots, slotIds } from '../lib/slots'
import { useAnnotationsStore } from './annotations'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

/**
 * Whether closing the app would lose something: the comparison has changed since it was last
 * exported or copied. The desktop app asks before closing then.
 */

/** Everything an export shows, to compare one moment with another. Only its parts' identity counts. */
export type Work = readonly unknown[]

/** The last work that went out. */
const useExportedStore = create<{ work: Work | null }>(() => ({ work: null }))

/** What an export made now would show, or null while there's no image. */
export function currentWork(): Work | null {
  const { slots } = useImageSlotsStore.getState()
  const { labels } = useSlotLabelsStore.getState()
  const ids = slotIds(loadedSlots(slots))
  if (ids.length === 0) return null
  return [
    useLayoutModeStore.getState().mode,
    useAnnotationsStore.getState().annotations,
    ...ids.flatMap((id) => [id, slots[id], labels[id]]),
  ]
}

/** Records that `work` was exported or copied: what was drawn, not what's there by now. */
export function markExported(work: Work | null) {
  useExportedStore.setState({ work })
}

/** Whether the open text editor holds something that isn't in the annotations yet. */
function textBeingTyped(): boolean {
  const { editing, draft } = useTextEditorStore.getState()
  if (!editing) return false
  const existing = useAnnotationsStore.getState().annotations.find((a) => a.id === editing.id)
  return draft.trimEnd() !== (existing?.kind === 'text' ? existing.text : '')
}

export function hasUnexportedWork(): boolean {
  const now = currentWork()
  if (!now) return false
  const { work } = useExportedStore.getState()
  const unchanged = work !== null && work.length === now.length && now.every((part, i) => part === work[i])
  return !unchanged || textBeingTyped()
}

/** Calls `tell` with whether there is any, now and whenever that changes. Returns a function that stops it. */
export function watchUnexportedWork(tell: (unexported: boolean) => void): () => void {
  let told = hasUnexportedWork()
  tell(told)
  function onChange() {
    const unexported = hasUnexportedWork()
    if (unexported === told) return
    told = unexported
    tell(unexported)
  }
  const stops = [
    useExportedStore,
    useImageSlotsStore,
    useLayoutModeStore,
    useSlotLabelsStore,
    useAnnotationsStore,
    useTextEditorStore,
  ].map((store) => store.subscribe(onChange))
  return () => stops.forEach((stop) => stop())
}
