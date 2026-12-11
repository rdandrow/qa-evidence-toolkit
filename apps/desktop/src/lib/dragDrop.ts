import type { DroppedFiles } from './slotDrop'

export function getImageFileFromDataTransfer(dataTransfer: DroppedFiles | null): File | null {
  if (!dataTransfer) return null

  for (const file of dataTransfer.files) {
    if (file.type.startsWith('image/')) {
      return file
    }
  }

  return null
}
