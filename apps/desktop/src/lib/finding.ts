import type { ImageAttachment } from '@qa-evidence-toolkit/core'
import type { LoadedImage } from './image'

/** A slot's screenshot as a core attachment: the building block of Compare's finding stub. */
export function toScreenshotAttachment(image: LoadedImage): ImageAttachment {
  return {
    kind: 'screenshot',
    name: image.name,
    dataUrl: image.dataUrl,
    width: image.width,
    height: image.height,
  }
}
