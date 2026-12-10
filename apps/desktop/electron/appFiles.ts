import path from 'node:path'

/**
 * The built page is served to its window from an address of its own, not from `file://`: a
 * page opened as a file can read any file on the machine, and its scripts are blocked.
 */
export const APP_SCHEME = 'app'
export const APP_HOST = 'compare'
export const APP_URL = `${APP_SCHEME}://${APP_HOST}/`

/** The file in the folder `root` that an address asks for, or null when it isn't one of the app's. */
export function appFile(root: string, address: string): string | null {
  let name: string
  try {
    const url = new URL(address)
    if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST) return null
    name = decodeURIComponent(url.pathname)
  } catch {
    return null
  }
  if (name.includes('\0')) return null
  const file = path.resolve(root, `.${name === '/' ? '/index.html' : name}`)
  return file.startsWith(root + path.sep) ? file : null
}
