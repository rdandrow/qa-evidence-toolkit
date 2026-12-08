import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useImageSlotsStore, type SlotId } from '../store/imageSlots'
import { loadImageFile } from '../lib/image'
import { getImageFileFromDataTransfer } from '../lib/dragDrop'
import { useSlotPaste } from '../lib/useSlotPaste'
import { useActiveSlotStore } from '../store/activeSlot'

interface ImageSlotProps {
  slot: SlotId
  label: string
}

export function ImageSlot({ slot, label }: ImageSlotProps) {
  const image = useImageSlotsStore((state) => state.slots[slot])
  const setSlotImage = useImageSlotsStore((state) => state.setSlotImage)
  const clearSlot = useImageSlotsStore((state) => state.clearSlot)
  const [error, setError] = useState<string | null>(null)
  const isActive = useActiveSlotStore((state) => state.active === slot)
  const setActive = useActiveSlotStore((state) => state.setActive)
  const setLoading = useActiveSlotStore((state) => state.setLoading)
  const inputRef = useRef<HTMLInputElement>(null)
  const zoneRef = useRef<HTMLDivElement>(null)
  const headingId = useId()
  // Counts attempts (and clears), so a load that finishes after a newer one is ignored.
  const latestAttempt = useRef(0)

  /** Drops any load still on the way: its result is ignored, and the slot counts as free again. */
  function abandonLoad() {
    latestAttempt.current += 1
    setLoading(slot, false)
  }

  function reject(message: string) {
    abandonLoad()
    setError(message)
  }

  async function acceptFile(file: File | null) {
    if (!file) return

    if (!file.type.startsWith('image/')) {
      reject('That file is not an image.')
      return
    }

    const attempt = ++latestAttempt.current
    setError(null)
    setLoading(slot, true)
    try {
      const loaded = await loadImageFile(file)
      if (attempt === latestAttempt.current) {
        setSlotImage(slot, loaded)
        // This slot has had its turn: the next paste goes to the next empty slot, not over this
        // one. A failed load leaves it active, so a retry lands here.
        if (useActiveSlotStore.getState().active === slot) setActive(null)
      }
    } catch {
      if (attempt === latestAttempt.current) setError('Could not load that file as an image.')
    } finally {
      if (attempt === latestAttempt.current) setLoading(slot, false)
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (event.dataTransfer.files.length === 0) return

    const imageFile = getImageFileFromDataTransfer(event.dataTransfer)
    if (!imageFile) {
      reject('That file is not an image.')
      return
    }

    void acceptFile(imageFile)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  useSlotPaste(slot, zoneRef, (file) => void acceptFile(file))

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    void acceptFile(event.target.files?.[0] ?? null)
    event.target.value = ''
  }

  function handleClear() {
    abandonLoad()
    clearSlot(slot)
    setError(null)
  }

  return (
    <div
      data-testid={`slot-${slot}-dropzone`}
      role="group"
      aria-labelledby={headingId}
      ref={zoneRef}
      data-active={isActive || undefined}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onPointerDown={() => setActive(slot)}
      className={`flex h-64 w-80 flex-col items-center justify-center rounded border-2 border-dashed border-neutral-300 bg-white p-4 text-center ${isActive ? 'ring-2 ring-blue-400' : ''}`}
    >
      <h2 id={headingId} className="mb-2 text-sm font-medium text-neutral-700">
        {label}
      </h2>
      {image ? (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden">
          <img
            src={image.dataUrl}
            alt={`${label} screenshot`}
            className="min-h-0 max-w-full flex-1 object-contain"
          />
          <p className="max-w-full truncate text-xs text-neutral-500">{image.name}</p>
          <button type="button" onClick={handleClear} className="text-xs text-blue-600 underline">
            Clear
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm text-neutral-500">Paste, drop, or choose a screenshot</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-2 text-xs text-blue-600 underline"
          >
            Choose file
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            aria-label={`Choose file for ${label}`}
            className="sr-only"
            onChange={handleFileInputChange}
          />
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
