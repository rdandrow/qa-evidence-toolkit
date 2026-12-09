/** True when the clipboard carries text (plain or rich), not only files such as a screenshot. */
export function clipboardHasText(event: ClipboardEvent): boolean {
  const items = event.clipboardData?.items
  if (!items) return false
  for (const item of items) {
    if (item.kind === 'string') return true
  }
  return false
}

export function getImageFileFromClipboard(event: ClipboardEvent): File | null {
  const items = event.clipboardData?.items
  if (!items) return null

  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      return item.getAsFile()
    }
  }

  return null
}
