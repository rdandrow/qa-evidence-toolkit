// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { allowsPermission, CONTENT_SECURITY_POLICY, isAppPage } from './security'

describe('isAppPage', () => {
  it('is true for the app and nothing else', () => {
    expect(isAppPage('app://compare/')).toBe(true)
    expect(isAppPage('app://compare/index.html#x')).toBe(true)
  })

  it.each([
    'https://example.com/',
    'app://compare.example.com/',
    'app://other/',
    'file:///etc/passwd',
    'data:text/html,hi',
    'about:blank',
    '',
    undefined,
  ])('is false for %s', (url) => {
    expect(isAppPage(url)).toBe(false)
  })
})

describe('allowsPermission', () => {
  it('lets the app write an image to the clipboard', () => {
    expect(allowsPermission('clipboard-sanitized-write', 'app://compare/')).toBe(true)
  })

  it.each(['clipboard-read', 'media', 'geolocation', 'notifications', 'openExternal', 'fileSystem'])(
    'refuses %s',
    (permission) => {
      expect(allowsPermission(permission, 'app://compare/')).toBe(false)
    },
  )

  it('refuses everything to any other page', () => {
    expect(allowsPermission('clipboard-sanitized-write', 'https://example.com/')).toBe(false)
  })
})

describe('the content security policy', () => {
  it('allows only the app itself, and images it holds as data', () => {
    expect(CONTENT_SECURITY_POLICY).toContain("default-src 'none'")
    expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self'")
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe|https?:|\*/)
  })
})
