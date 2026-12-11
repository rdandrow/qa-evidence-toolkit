import { create } from 'zustand'
import { samePlainData } from '../lib/history'
import type { LoadedImage } from '../lib/image'
import { slotIds } from '../lib/slots'
import { useAnnotationsStore } from './annotations'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

/**
 * Whether closing the app would lose something: the comparison has changed since it was last
 * exported or copied. The desktop app asks before closing then.
 */

/** Everything an export shows, to compare one moment with another. */
export type Work = readonly unknown[]

/** The last work that went out. */
export const useExportedStore = create<{ work: Work | null }>(() => ({ work: null }))

// An image stands in the work as a number: the record of the last export shouldn't keep a
// cleared image's megabytes.
const imageNumbers = new WeakMap<LoadedImage, number>()
let lastNumber = 0
function numberOf(image: LoadedImage): number {
  const number = imageNumbers.get(image) ?? ++lastNumber
  imageNumbers.set(image, number)
  return number
}

/** What an export made now would show, or null while there's no image. */
export function currentWork(): Work | null {
  const { slots } = useImageSlotsStore.getState()
  const { labels } = useSlotLabelsStore.getState()
  const images = slotIds(slots).flatMap((id) => {
    const image = slots[id]
    return image ? [id, numberOf(image), labels[id]] : []
  })
  if (images.length === 0) return null
  return [useLayoutModeStore.getState().mode, useAnnotationsStore.getState().annotations, ...images]
}

// By content, not identity: a layout change places the markup again, as a new list that
// often holds the same.
const sameWork = (a: Work | null, b: Work | null) => a === b || samePlainData(a, b)

/** Records that `work` was exported or copied: what was drawn, not what's there by now. */
export function markExported(work: Work | null) {
  useExportedStore.setState((state) => (sameWork(state.work, work) ? state : { work }))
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
  return !sameWork(useExportedStore.getState().work, now) || textBeingTyped()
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
