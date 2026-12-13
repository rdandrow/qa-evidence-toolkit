import { useRef, useState, type DragEvent } from 'react'
import { flushSync } from 'react-dom'
import { dropOnSlot } from '../lib/slotDrop'
import { SLOT_IDS, slotIds, type SlotId } from '../lib/slots'
import { useImageSlotsStore } from '../store/imageSlots'
import { forgetSlot } from '../store/slotLoads'
import { DEFAULT_LABELS, useSlotLabelsStore } from '../store/slotLabels'
import { Button } from './Button'
import { ImageSlot } from './ImageSlot'

/** The image cards, and the button that adds one (up to four). */
export function SlotList() {
  const slots = useImageSlotsStore((state) => state.slots)
  const addSlot = useImageSlotsStore((state) => state.addSlot)
  const removeSlot = useImageSlotsStore((state) => state.removeSlot)
  const setLabel = useSlotLabelsStore((state) => state.setLabel)
  const [added, setAdded] = useState<SlotId | null>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const ids = slotIds(slots)

  function add(): SlotId | null {
    addSlot()
    const slot = slotIds(useImageSlotsStore.getState().slots).find((id) => !ids.includes(id)) ?? null
    setAdded(slot)
    return slot
  }

  // The button looks like a place to drop a file, so it is one: it adds an image with it.
  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    if (event.dataTransfer.files.length === 0) return
    event.preventDefault()
    // Rendered at once, so the new slot is there to take the file.
    const slot = flushSync(add)
    if (slot) dropOnSlot(slot, event.dataTransfer)
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>) {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault()
  }

  function remove(slot: SlotId) {
    // Rendered at once, so there's an Add button to take the focus from the one that goes.
    flushSync(() => {
      // No load lands in it, it's no longer the paste target, and its error goes.
      forgetSlot(slot)
      removeSlot(slot)
      setLabel(slot, DEFAULT_LABELS[slot])
      setAdded(null)
    })
    addRef.current?.focus()
  }

  return (
    <div className="flex shrink-0 flex-wrap justify-center gap-3 border-b border-line bg-surface px-6 py-3">
      {ids.map((id) => (
        <ImageSlot key={id} slot={id} focusLabel={id === added} onRemove={() => remove(id)} />
      ))}
      {ids.length < SLOT_IDS.length && (
        <Button ref={addRef} variant="tile" onClick={add} onDragOver={handleDragOver} onDrop={handleDrop} className="w-28">
          + Add image
        </Button>
      )}
    </div>
  )
}
