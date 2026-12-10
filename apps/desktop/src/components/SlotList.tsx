import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { SLOT_IDS, slotIds, type SlotId } from '../lib/slots'
import { useImageSlotsStore } from '../store/imageSlots'
import { DEFAULT_LABELS, useSlotLabelsStore } from '../store/slotLabels'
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

  function add() {
    addSlot()
    setAdded(slotIds(useImageSlotsStore.getState().slots).find((id) => !ids.includes(id)) ?? null)
  }

  function remove(slot: SlotId) {
    // Rendered at once, so there's an Add button to take the focus from the one that goes.
    flushSync(() => {
      removeSlot(slot)
      setLabel(slot, DEFAULT_LABELS[slot])
      setAdded(null)
    })
    addRef.current?.focus()
  }

  return (
    <div className="mx-auto flex flex-wrap justify-center gap-6">
      {ids.map((id) => (
        <ImageSlot key={id} slot={id} focusLabel={id === added} onRemove={() => remove(id)} />
      ))}
      {ids.length < SLOT_IDS.length && (
        <button
          ref={addRef}
          type="button"
          onClick={add}
          className="h-64 w-32 rounded border-2 border-dashed border-neutral-300 text-sm text-neutral-600 hover:bg-white"
        >
          + Add image
        </button>
      )}
    </div>
  )
}
