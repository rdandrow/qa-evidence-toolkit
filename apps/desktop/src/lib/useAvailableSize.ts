import { useEffect, useLayoutEffect, useState } from 'react'
import type { ImageDimensions } from './layout'

/**
 * The width of an element (tracked with a ResizeObserver) and the window's height
 * (tracked on resize), for fitting the canvas to the page.
 *
 * Returns a callback ref rather than taking a ref object: the element may mount after the
 * hook (the canvas renders only once both images load), and a callback ref re-runs the
 * measurement when it does. Width is 0 until an element is attached.
 */
export function useAvailableSize(): [(element: Element | null) => void, ImageDimensions] {
  const [element, setElement] = useState<Element | null>(null)
  const [width, setWidth] = useState(0)
  const [height, setHeight] = useState(() => window.innerHeight)

  useLayoutEffect(() => {
    if (!element) return
    const measure = () => setWidth(element.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  useEffect(() => {
    const onResize = () => setHeight(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return [setElement, { width, height }]
}
