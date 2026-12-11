import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type PointerEvent } from 'react'
import { useImageSlotsStore, type SlotId } from '../store/imageSlots'
import { loadImageFile } from '../lib/image'
import { EMPTY_SLOT_PROMPT, isRemovable } from '../lib/slots'
import { getImageFileFromDataTransfer } from '../lib/dragDrop'
import { takeDrops, type DroppedFiles } from '../lib/slotDrop'
import { useSlotPaste } from '../lib/useSlotPaste'
import { isTyping } from '../lib/useAnnotationKeyboard'
import { useActiveSlotStore } from '../store/activeSlot'
import { DEFAULT_LABELS, LABEL_COUNTER_FROM, LABEL_MAX_LENGTH, useSlotLabelsStore } from '../store/slotLabels'
import { Button } from './Button'
import { CloseIcon, ImageIcon } from './icons'

interface ImageSlotProps {
  slot: SlotId
  /** Puts the focus in the label field, ready to type over, when the slot appears. */
  focusLabel?: boolean
  /** Removes the slot. The first two have no Remove button. */
  onRemove?: () => void
}

export function ImageSlot({ slot, focusLabel = false, onRemove }: ImageSlotProps) {
  const label = useSlotLabelsStore((state) => state.labels[slot])
  const setLabel = useSlotLabelsStore((state) => state.setLabel)
  // What assistive technology calls this slot: its label, or its usual name while that's blank.
  const name = label.trim() || DEFAULT_LABELS[slot]
  const image = useImageSlotsStore((state) => state.slots[slot])
  const setSlotImage = useImageSlotsStore((state) => state.setSlotImage)
  const clearSlot = useImageSlotsStore((state) => state.clearSlot)
  const [error, setError] = useState<string | null>(null)
  const isActive = useActiveSlotStore((state) => state.active === slot)
  const loading = useActiveSlotStore((state) => state.loading.includes(slot))
  const setActive = useActiveSlotStore((state) => state.setActive)
  const setLoading = useActiveSlotStore((state) => state.setLoading)
  const removable = isRemovable(slot) && onRemove !== undefined
  const nearLimit = label.length >= LABEL_COUNTER_FROM
  const counterId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const zoneRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLInputElement>(null)
  // Counts attempts (and clears), so a load that finishes after a newer one is ignored.
  const latestAttempt = useRef(0)

  useEffect(() => {
    if (!focusLabel) return
    labelRef.current?.focus()
    labelRef.current?.select()
  }, [focusLabel])

  // A removed slot ignores a load still on the way, and is no longer loading or the paste
  // target: a paste aimed at it would go nowhere.
  useEffect(
    () => () => {
      latestAttempt.current += 1
      const { active, setActive, setLoading } = useActiveSlotStore.getState()
      setLoading(slot, false)
      if (active === slot) setActive(null)
    },
    [slot],
  )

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

  // The slot claims only drags that carry files. Text dragged onto its label field is the
  // field's to take.
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (event.dataTransfer.files.length === 0) return
    event.preventDefault()
    acceptDrop(event.dataTransfer)
  }

  function acceptDrop(data: DroppedFiles) {
    const imageFile = getImageFileFromDataTransfer(data)
    if (!imageFile) {
      reject('That file is not an image.')
      return
    }

    void acceptFile(imageFile)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault()
  }

  // Files dropped on this slot's empty panel on the canvas come here too.
  const latestAcceptDrop = useRef(acceptDrop)
  useEffect(() => {
    latestAcceptDrop.current = acceptDrop
  })
  useEffect(() => takeDrops(slot, (data) => latestAcceptDrop.current(data)), [slot])

  useSlotPaste(slot, zoneRef, (file) => void acceptFile(file))

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    void acceptFile(event.target.files?.[0] ?? null)
    event.target.value = ''
  }

  // Pressing the slot makes it the paste target, except on its label field: that press is
  // for typing.
  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!isTyping(event.target)) setActive(slot)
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
      aria-label={name}
      ref={zoneRef}
      data-active={isActive || undefined}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onPointerDown={handlePointerDown}
      aria-busy={loading}
      className={`group relative flex min-h-24 w-80 items-center gap-3 rounded-card border bg-raised p-2.5 ${isActive ? 'border-accent-ink ring-2 ring-accent-ink' : 'border-line'}`}
    >
      <div
        className={`flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-control text-ink-muted ${image ? 'bg-app' : 'border border-dashed border-control-line'}`}
      >
        {image ? (
          <img src={image.dataUrl} alt={`${name} screenshot`} className="size-full object-contain" />
        ) : (
          <ImageIcon />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <div className={`flex w-full items-center gap-2 ${removable ? 'pr-7' : ''}`}>
          <input
            ref={labelRef}
            type="text"
            aria-label="Image label"
            aria-describedby={nearLimit ? counterId : undefined}
            value={label}
            maxLength={LABEL_MAX_LENGTH}
            placeholder="Add a label"
            onChange={(event) => setLabel(slot, event.target.value)}
            className="-ml-1.25 min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 text-ui font-semibold text-ellipsis placeholder:font-normal placeholder:text-ink-muted hover:border-control-line focus:border-transparent focus-visible:outline-offset-0"
          />
          {nearLimit && (
            <span id={counterId} className="hidden text-note text-ink-muted tabular-nums group-focus-within:inline">
              {label.length}/{LABEL_MAX_LENGTH}
            </span>
          )}
        </div>
        <p className="max-w-full truncate text-note text-ink-muted">
          {loading ? 'Loading…' : (image?.name ?? EMPTY_SLOT_PROMPT)}
        </p>
        {error && (
          <p role="alert" className="text-note text-danger">
            {error}
          </p>
        )}
        {image ? (
          <Button variant="link" onClick={handleClear}>
            Clear
          </Button>
        ) : (
          <>
            <Button variant="link" onClick={() => inputRef.current?.click()}>
              Choose file
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              aria-label={`Choose file for ${name}`}
              className="sr-only"
              onChange={handleFileInputChange}
            />
          </>
        )}
      </div>
      {removable && (
        <Button
          variant="quiet"
          icon
          aria-label={`Remove ${name}`}
          title="Remove this image"
          onClick={onRemove}
          className="absolute top-1 right-1"
        >
          <CloseIcon />
        </Button>
      )}
    </div>
  )
}
