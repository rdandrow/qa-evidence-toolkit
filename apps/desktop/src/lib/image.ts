export interface LoadedImage {
  name: string
  dataUrl: string
  width: number
  height: number
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.width, height: image.height })
    image.onerror = () => reject(new Error('Failed to decode image'))
    image.src = dataUrl
  })
}

export async function loadImageFile(file: File): Promise<LoadedImage> {
  const dataUrl = await readFileAsDataUrl(file)
  const { width, height } = await getImageDimensions(dataUrl)
  // An SVG that declares width="0" or height="0" decodes with that size (checked in Chrome,
  // where one with no size at all gets 300x150). The layout divides by both.
  if (!(width > 0 && height > 0)) throw new Error('Image has no size')
  return { name: file.name, dataUrl, width, height }
}
