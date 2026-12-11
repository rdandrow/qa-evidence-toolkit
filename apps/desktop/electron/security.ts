import { APP_HOST, APP_SCHEME } from './appFiles'

/**
 * Only what the app itself ships, plus images it holds in memory (`data:` for a loaded
 * screenshot). It has no reason to reach the network.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

/** Whether an address is the app's own page, the only one that may open, navigate or call in. */
export function isAppPage(address: string | undefined): boolean {
  if (!address || !URL.canParse(address)) return false
  const url = new URL(address)
  return url.protocol === `${APP_SCHEME}:` && url.host === APP_HOST
}

/**
 * Copying the comparison is the only permission the app uses. Pasting an image needs none:
 * the paste event carries it.
 */
export function allowsPermission(permission: string, address: string | undefined): boolean {
  return permission === 'clipboard-sanitized-write' && isAppPage(address)
}
